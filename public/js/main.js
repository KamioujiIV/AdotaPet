// Inicialização: o dc-runtime lê a lógica da página do conteúdo de <script data-dc-script>.
// Como ela fica em um arquivo separado (js/app.js), buscamos o arquivo, entregamos o código
// ao elemento e só então carregamos o runtime, que renderiza o template <x-dc>.
(async () => {
  const logicEl = document.querySelector('script[data-dc-script]');
  try {
    const res = await fetch(logicEl.getAttribute('src'));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    logicEl.textContent = await res.text();
  } catch (err) {
    console.error('[AdotaPet] não foi possível carregar a lógica da página:', err);
    return;
  }
  const runtime = document.createElement('script');
  runtime.src = 'js/vendor/dc-runtime.js';
  document.head.appendChild(runtime);
})();
