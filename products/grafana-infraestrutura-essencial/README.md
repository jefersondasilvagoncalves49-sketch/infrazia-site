# Kit Grafana — Infraestrutura Essencial INFRAZIA
Versão comercial: **1.0.0** (pacote inicial).

## O que acompanha
- Dashboard **Linux Fleet**: visão por host para inventário de hardware complementar, temperatura, saúde SMART, desgaste e horas de uso, com painel HTML Graphics.
- Dashboard **Linux Hardware**: gráficos de temperatura, desgaste SMART, horas ligadas e indicadores NVMe.
- Template complementar **INFRAZIA Linux Hardware** para Zabbix 7.4.
- Coletor Linux read-only para sensores e inventário de hardware.
- Configuração do Zabbix Agent 2 e helper SMART restrito.
- Este guia de instalação e uma licença de uso.

## Compatibilidade e dependências
- Grafana 13.0.2 (versão em que os dashboards de origem foram validados).
- Zabbix 7.4 e datasource **Zabbix** da comunidade: `alexanderzobnin-zabbix-datasource`.
- Plugin **HTML Graphics** da Volkov Labs: `gapit-htmlgraphics-panel` (necessário apenas para o dashboard Linux Fleet).
- Linux com Zabbix Agent 2; o pacote do coletor foi validado no Raspberry Pi ARM64. Outras distribuições/arquiteturas exigem validação local.
- A telemetria SMART depende de `smartmontools`, suporte do controlador/disco e permissões. Alguns adaptadores USB não expõem todos os atributos.

## Instalação resumida
1. Faça backup dos dashboards e da configuração do Zabbix.
2. Instale os plugins necessários no Grafana e reinicie o serviço:
   ```bash
   grafana-cli plugins install alexanderzobnin-zabbix-datasource
   grafana-cli plugins install gapit-htmlgraphics-panel
   ```
   Em instalações recentes, o comando equivalente pode ser `grafana cli plugins install ...`.
3. Configure a fonte de dados Zabbix no Grafana e valide a conexão com a API.
4. No Zabbix 7.4, importe `zabbix/infrazia_linux_hardware.yaml`. Vincule a template complementar junto da template oficial **Linux by Zabbix agent active**; não substitua a template oficial.
5. Instale o coletor em `/opt/infrazia/scripts/linux/infrazia_hardware.py`, copie o arquivo `agent2/infrazia_linux_hardware.conf` para o diretório de inclusão do Agent 2 e ajuste permissões/paths conforme a distribuição.
6. Para SMART, instale `smartmontools`, revise o helper e o sudoers restrito antes de executar `agent2/install_infrazia_smart_helper.sh`. O helper usa somente comandos SMART de leitura e valida o nome do dispositivo.
7. Importe os dois JSON em **Grafana → Dashboards → Import**. Selecione a fonte de dados Zabbix quando solicitado.
8. Se os nomes dos itens ou grupos forem personalizados, ajuste os filtros dos painéis para corresponder aos nomes da sua instalação.

## O que o pacote não faz
- Não instala Grafana, Zabbix Server ou Agent 2 automaticamente.
- Não cria hosts, credenciais, fontes de dados ou alertas de infraestrutura por conta própria.
- Não promete métricas SMART em discos/controladores que não as disponibilizam.
- Não inclui suporte remoto, hospedagem, monitoramento gerenciado ou licenças dos plugins de terceiros.

## Privacidade e segurança
O coletor geral é read-only e não envia dados para a INFRAZIA. O helper SMART expõe somente campos permitidos e não encaminha números de série, WWN ou dados de identificação completos. Revise os arquivos e permissões antes de aplicar em produção.

## Suporte
A instalação e a compatibilidade dependem do ambiente. Para suporte comercial, use o canal oficial da INFRAZIA informado no site.

## Arquivos
- `dashboards/`: exports JSON do Grafana.
- `zabbix/`: template complementar.
- `agent2/`: coletor, UserParameters e helper SMART.
- `LICENSE.txt`: licença de uso do pacote.
