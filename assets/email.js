// Clicking any email link offers two choices, copy or Gmail, instead of opening a mail program.
(() => {
  const EMAIL = 'ivan.lafranca@bse.eu';
  const GMAIL = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(EMAIL);
  let box = null;
  const close = () => { box?.remove(); box = null; };

  async function copy() {
    try { await navigator.clipboard.writeText(EMAIL); return true; }
    catch {                                   // older way, for pages served without https
      const t = document.createElement('textarea');
      t.value = EMAIL; document.body.appendChild(t); t.select();
      const ok = document.execCommand('copy'); t.remove(); return ok;
    }
  }

  function open() {
    close();
    box = document.createElement('div');
    box.className = 'mailbox';
    box.innerHTML = `<div role="dialog" aria-label="Email me">
      <button type="button" class="x" aria-label="Close">✕</button>
      <p>${EMAIL}</p>
      <button type="button" class="btn fill copy">Copy email</button>
      <a class="btn" href="${GMAIL}" target="_blank" rel="noopener noreferrer">Open Gmail</a>
    </div>`;
    box.addEventListener('click', async e => {
      if (e.target === box || e.target.closest('.x, a')) return close();
      if (e.target.closest('.copy')) e.target.textContent = (await copy()) ? 'Copied ✓' : 'Select and copy above';
    });
    document.body.appendChild(box);
  }

  document.querySelectorAll('a[href^="mailto:"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(); }));
  addEventListener('keydown', e => e.key === 'Escape' && close());
})();
