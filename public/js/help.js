// help.js — розкривні відповіді (FAQ)
(async () => {
  await App.ready;
  document.querySelectorAll('.faq button').forEach(btn => {
    btn.onclick = () => btn.parentElement.classList.toggle('open');
  });
})();
