// Inicialização: js/app.js (lógica da página) já foi carregado como <script> comum e registrou
// window.__dcLogic. Agora carregamos o dc-runtime, que monta o template <x-dc> de index.html.
const runtime = document.createElement('script');
runtime.src = 'js/vendor/dc-runtime.js';
document.head.appendChild(runtime);
