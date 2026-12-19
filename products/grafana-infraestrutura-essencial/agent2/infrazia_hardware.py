#!/usr/bin/env python3
"""INFRAZIA Linux hardware inventory. Read-only; no sudo, installs or service changes."""
from __future__ import annotations
import argparse
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
from typing import Any

STATUS = ("available", "not_installed", "permission_denied", "not_present", "unsupported", "read_error")


def has_useful_smart_payload(payload: dict[str, Any]) -> bool:
    """Return True only when SMART contains an actual health value."""
    smart_status = payload.get("smart_status")
    if isinstance(smart_status, dict) and isinstance(smart_status.get("passed"), bool):
        return True

    ata_payload = payload.get("ata_smart_attributes")
    ata_table = ata_payload.get("table", []) if isinstance(ata_payload, dict) else []
    if isinstance(ata_table, list) and any(
        isinstance(item, dict)
        and item.get("id") is not None
        and isinstance(item.get("raw"), dict)
        and isinstance(item["raw"].get("value"), (int, float))
        and not isinstance(item["raw"].get("value"), bool)
        for item in ata_table
    ):
        return True

    nvme_log = payload.get("nvme_smart_health_information_log")
    nvme_fields = (
        "critical_warning", "temperature", "available_spare",
        "available_spare_threshold", "percentage_used", "power_on_hours",
        "media_errors", "unsafe_shutdowns", "num_err_log_entries",
    )
    return isinstance(nvme_log, dict) and any(
        isinstance(nvme_log.get(key), (int, float))
        and not isinstance(nvme_log.get(key), bool)
        for key in nvme_fields
    )


def read_text(path: Path) -> tuple[str | None, str]:
    try:
        return path.read_text(encoding="utf-8").strip(), "available"
    except PermissionError:
        return None, "permission_denied"
    except FileNotFoundError:
        return None, "not_present"
    except OSError:
        return None, "read_error"

def run_command(args: list[str], timeout: int = 8) -> tuple[str | None, str]:
    if not shutil.which(args[0]):
        return None, "not_installed"
    try:
        p = subprocess.run(args, text=True, capture_output=True, timeout=timeout, check=False)
    except PermissionError:
        return None, "permission_denied"
    except subprocess.TimeoutExpired:
        return None, "read_error"
    except OSError:
        return None, "read_error"
    output = (p.stdout or "") + "\n" + (p.stderr or "")
    low = output.lower()
    if any(x in low for x in ("permission denied", "operation not permitted", "need root")):
        return output.strip(), "permission_denied"
    if p.returncode not in (0, 2):  # smartctl uses bit flags; health is parsed separately
        return output.strip(), "read_error"
    return output.strip(), "available"

def sensor_inventory(root: Path = Path("/sys")) -> dict[str, Any]:
    sensors: list[dict[str, Any]] = []
    errors: list[str] = []
    hwmon_root = root / "class/hwmon"
    try:
        chips = sorted(hwmon_root.iterdir())
    except FileNotFoundError:
        chips = []
    except PermissionError:
        chips = []
        errors.append("hwmon:permission_denied")
    for chip in chips:
        name, name_status = read_text(chip / "name")
        for input_path in sorted(chip.glob("temp*_input")):
            raw, state = read_text(input_path)
            stem = input_path.name[:-6]  # remove _input
            label, _ = read_text(chip / f"{stem}_label")
            value = None
            if raw is not None:
                try:
                    value = round(int(raw) / 1000.0, 3)
                except ValueError:
                    state = "read_error"
            sensors.append({
                "source": "hwmon", "chip": name, "chip_status": name_status,
                "sensor": stem, "label": label or None, "temperature_c": value,
                "status": state,
            })
    thermal_root = root / "class/thermal"
    try:
        zones = sorted(thermal_root.glob("thermal_zone*"))
    except OSError:
        zones = []
    for zone in zones:
        raw, state = read_text(zone / "temp")
        kind, _ = read_text(zone / "type")
        value = None
        if raw is not None:
            try:
                number = float(raw)
                value = round(number / 1000.0 if abs(number) >= 1000 else number, 3)
            except ValueError:
                state = "read_error"
        sensors.append({
            "source": "thermal", "chip": None, "sensor": zone.name,
            "label": kind or None, "temperature_c": value, "status": state,
        })
    return {"status": "available" if sensors else ("permission_denied" if errors else "not_present"),
            "sensors": sensors, "errors": errors}

def block_inventory() -> dict[str, Any]:
    output, state = run_command(["lsblk", "-J", "-b", "-o",
        "NAME,KNAME,TYPE,SIZE,ROTA,RO,TRAN,FSTYPE,MOUNTPOINTS,MODEL"])
    if state != "available" or not output:
        return {"status": state, "disks": [], "partitions": []}
    try:
        tree = json.loads(output).get("blockdevices", [])
    except (ValueError, AttributeError):
        return {"status": "read_error", "disks": [], "partitions": []}
    disks: list[dict[str, Any]] = []
    partitions: list[dict[str, Any]] = []
    ignored = {"loop", "rom", "ram"}
    def walk(nodes: list[dict[str, Any]]) -> None:
        for item in nodes:
            kind = item.get("type")
            if kind not in ignored:
                record = {k: item.get(k) for k in
                    ("name", "kname", "type", "size", "rota", "ro", "tran", "fstype", "mountpoints", "model")}
                # Explicitly omit serial/WWN and other identifiers.
                if kind == "disk":
                    disks.append(record)
                elif kind == "part":
                    partitions.append(record)
            walk(item.get("children") or [])
    walk(tree)
    return {"status": "available", "disks": disks, "partitions": partitions}

def smartctl_json(device: str, timeout: int = 10) -> tuple[dict[str, Any] | None, str]:
    """Use the root-owned, fixed-command SMART helper; never invoke smartctl as zabbix."""
    if not shutil.which("sudo"):
        return None, "not_installed"
    name = Path(device).name
    if not re.fullmatch(r"(?:sd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme[0-9]+n[0-9]+|mmcblk[0-9]+)", name):
        return None, "unsupported"
    try:
        proc = subprocess.run(
            ["sudo", "-n", "/usr/local/sbin/infrazia-smart-status", name],
            text=True, capture_output=True, timeout=timeout, check=False,
        )
    except PermissionError:
        return None, "permission_denied"
    except (subprocess.TimeoutExpired, OSError):
        return None, "read_error"

    stderr = (proc.stderr or "").lower()
    if any(term in stderr for term in (
        "permission denied", "operation not permitted", "not allowed",
        "a password is required", "may not run sudo",
    )):
        return None, "permission_denied"
    try:
        payload = json.loads(proc.stdout)
    except (ValueError, TypeError):
        return None, "read_error"
    if not isinstance(payload, dict):
        return None, "read_error"

    state = payload.pop("infrazia_status", None)
    if state not in STATUS:
        return None, "read_error"
    if state != "available":
        return None, state

    if not has_useful_smart_payload(payload):
        return None, "unsupported"
    return payload, "available"


def smart_inventory(disks: list[dict[str, Any]], only_kname: str | None = None) -> dict[str, Any]:
    if not shutil.which("sudo"):
        return {"status": "not_installed", "devices": []}
    results = []
    for disk in disks:
        kname = str(disk.get("kname") or disk.get("name") or "")
        if only_kname is not None and kname != only_kname:
            continue
        device = "/dev/" + kname
        data, state = smartctl_json(device)
        if data is not None and not has_useful_smart_payload(data):
            data, state = None, "unsupported"
        health = "unknown"
        wear_percent = None
        power_on_hours = None
        attributes: list[dict[str, Any]] = []
        critical_warning = None
        media_errors = None
        unsafe_shutdowns = None
        temperature_c = None
        if data is not None:
            smart_status_payload = data.get("smart_status")
            passed = smart_status_payload.get("passed") if isinstance(smart_status_payload, dict) else None
            if passed is True:
                health = "passed"
            elif passed is False:
                health = "failed"

            # ATA SMART attributes: retain only operational fields, never IDs
            # such as serial number or WWN.
            ata_payload = data.get("ata_smart_attributes")
            table = ata_payload.get("table", []) if isinstance(ata_payload, dict) else []
            for attr in table if isinstance(table, list) else []:
                if not isinstance(attr, dict):
                    continue
                attr_id = attr.get("id")
                raw = attr.get("raw", {})
                raw_value = raw.get("value") if isinstance(raw, dict) else None
                name = attr.get("name")
                normalized = {
                    "id": attr_id, "name": name,
                    "value": attr.get("value"), "worst": attr.get("worst"),
                    "threshold": attr.get("thresh"), "raw_value": raw_value,
                }
                if attr_id == 9 and isinstance(raw_value, (int, float)):
                    power_on_hours = int(raw_value)
                attributes.append(normalized)
                if name == "Temperature_Celsius" and isinstance(raw_value, (int, float)):
                    temperature_c = float(raw_value)

            reported_temperature = data.get("temperature", {})
            if isinstance(reported_temperature, dict):
                current_temperature = reported_temperature.get("current")
                if isinstance(current_temperature, (int, float)):
                    temperature_c = float(current_temperature)

            nvme_log = data.get("nvme_smart_health_information_log", {})
            if isinstance(nvme_log, dict):
                used = nvme_log.get("percentage_used")
                if isinstance(used, (int, float)):
                    wear_percent = float(used)
                hours = nvme_log.get("power_on_hours")
                if isinstance(hours, (int, float)):
                    power_on_hours = int(hours)
                critical = nvme_log.get("critical_warning")
                if isinstance(critical, int):
                    critical_warning = critical
                errors = nvme_log.get("media_errors")
                if isinstance(errors, int):
                    media_errors = errors
                shutdowns = nvme_log.get("unsafe_shutdowns")
                if isinstance(shutdowns, int):
                    unsafe_shutdowns = shutdowns
                temp = nvme_log.get("temperature")
                if isinstance(temp, (int, float)):
                    temperature_c = float(temp)
        results.append({
            "device": device, "status": state, "health": health,
            "wear_percent": wear_percent, "power_on_hours": power_on_hours,
            "critical_warning": critical_warning, "media_errors": media_errors,
            "unsafe_shutdowns": unsafe_shutdowns, "temperature_c": temperature_c,
            "attributes": attributes,
        })
    return {"status": "available" if any(x["status"] == "available" for x in results)
            else (results[0]["status"] if results else "not_present"), "devices": results}

def nvme_inventory(sys_root: Path = Path("/sys")) -> dict[str, Any]:
    root = sys_root / "class/nvme"
    try:
        controllers = sorted(x.name for x in root.iterdir() if x.name.startswith("nvme"))
    except FileNotFoundError:
        controllers = []
    except PermissionError:
        return {"status": "permission_denied", "controllers": [], "cli_status": "not_checked"}
    if not controllers:
        return {"status": "not_present", "controllers": [], "cli_status": "not_checked"}
    output, cli_state = run_command(["nvme", "list", "-o", "json"])
    return {"status": "available", "controllers": controllers, "cli_status": cli_state,
            "cli_output": output[:4000] if output else None}

def collect(sys_root: Path = Path("/sys"), include_smart: bool = True) -> dict[str, Any]:
    blocks = block_inventory()
    disks = blocks["disks"]
    return {
        "schema_version": 1,
        "profile": "linux_host_hardware",
        "read_only": True,
        "sensors": sensor_inventory(sys_root),
        "storage": blocks,
        "smart": (smart_inventory(disks) if include_smart else {"status": "separate_collection", "devices": []})
                 if blocks["status"] == "available" else {"status": blocks["status"], "devices": []},
        "nvme": nvme_inventory(sys_root),
        "notes": [
            "Temperatures are not assigned to CPU/GPU unless the kernel exposes an explicit label.",
            "SMART permission errors are not disk-health failures.",
            "CPU, memory, filesystem, network and disk-I/O metrics remain with the official Zabbix template.",
            "No serial numbers, credentials or application data are collected."
        ],
    }

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sys-root", type=Path, default=Path("/sys"), help=argparse.SUPPRESS)
    parser.add_argument("--compact", action="store_true",
                        help="Emit compact JSON for Zabbix master item transport.")
    parser.add_argument("--exclude-smart", action="store_true",
                        help="Skip SMART in the general inventory; query disks individually.")
    parser.add_argument("--smart-device",
                        help="Return SMART JSON for one /dev device basename (e.g. sda or nvme0n1).")
    args = parser.parse_args()
    separators = (",", ":") if args.compact else None
    if args.smart_device is not None:
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,64}", args.smart_device):
            parser.error("--smart-device accepts only a device basename, not a path or shell expression")
        devices = block_inventory().get("disks", [])
        result = smart_inventory(devices, only_kname=args.smart_device)
        payload = result["devices"][0] if result["devices"] else {
            "device": "/dev/" + args.smart_device, "status": "not_present",
            "health": "unknown", "wear_percent": None, "power_on_hours": None,
            "critical_warning": None, "media_errors": None, "unsafe_shutdowns": None,
            "temperature_c": None, "attributes": [],
        }
    else:
        payload = collect(args.sys_root, include_smart=not args.exclude_smart)
    print(json.dumps(payload, ensure_ascii=False,
                     indent=None if args.compact else 2,
                     separators=separators, sort_keys=True))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
