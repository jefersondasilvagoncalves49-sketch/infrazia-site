(async function(){
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const order_nsu=params.get("order_nsu");
  const transaction_nsu=params.get("transaction_nsu");
  const slug=params.get("slug");
  const receipt=params.get("receipt_url");
  if(receipt) $("payment-note").textContent="Comprovante disponível na InfinitePay.";
  if(!order_nsu||!transaction_nsu||!slug){
    $("payment-title").textContent="Aguardando confirmação";
    $("payment-message").textContent="Não recebemos todos os dados de retorno da InfinitePay. Se o pagamento foi concluído, aguarde alguns instantes e atualize esta página.";
    return;
  }
  try{
    const response=await fetch("/api/download",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({order_nsu,transaction_nsu,slug})});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||"Pagamento ainda não confirmado.");
    $("payment-title").textContent="Pagamento confirmado!";
    $("payment-message").textContent="Tudo certo. Seu produto digital está pronto para baixar.";
    $("download-button").href=data.download_url;
    $("download-button").hidden=false;
    $("payment-note").textContent="Por segurança, o link de download fica disponível por 5 minutos. Guarde o arquivo após baixar.";
  }catch(error){
    $("payment-title").textContent="Estamos finalizando seu pedido";
    $("payment-message").textContent=error.message;
    $("payment-note").textContent="Se o pagamento acabou de ser aprovado, aguarde um minuto e atualize esta página. Se o problema continuar, fale com a INFRAZIA.";
  }
})();