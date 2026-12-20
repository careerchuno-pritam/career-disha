// Guardian consent page (no login). The token in the link is the only credential and works once.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = document.getElementById('g');
const token = new URLSearchParams(location.search).get('t') || '';
const call = async (body) => { const r = await fetch('/api/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, data: await r.json().catch(() => ({})) }; };
const card = (html) => { root.innerHTML = `<div class="card">${html}</div>`; };
const links = '<p class="small"><a href="/#/privacy" target="_blank" rel="noopener">Privacy Policy</a> · <a href="/#/terms" target="_blank" rel="noopener">Terms and Conditions</a> · <a href="/#/guardian-info" target="_blank" rel="noopener">Child and Guardian Privacy Information</a> · <a href="/#/delete-data" target="_blank" rel="noopener">Data Deletion Request</a></p>';

(async () => {
  if (!token) return card('<h1>Invalid link</h1><p>This consent link is not valid.</p>');
  const { ok, data } = await call({ action: 'info', token });
  if (!ok) return card('<h1>Link not found</h1><p>This link is invalid or has already been used.</p>');
  if (data.status !== 'pending') return card(`<h1>Already handled</h1><p>This request is <b>${esc(data.status)}</b>. If you need to change your decision, contact the school or use the Data Deletion Request page.</p>${links}`);
  card(`<h1 style="font-size:1.5rem">Guardian consent</h1>
    <p><b>${esc(data.student_name || 'A student')}</b> wants to use Career Disha, a career-exploration tool run with MBLM School, and has named you as their parent or guardian.</p>
    <p>If you agree, we will save the student’s answers to twelve career-interest questions and the results made from them, for up to 24 months. They are never shown publicly or sold, and only the student can share them with a teacher or counsellor. You can withdraw consent or ask for deletion at any time.</p>
    <div class="note warn small">This site is in testing mode while legal review is pending.</div>${links}
    <div class="row" style="margin-top:16px"><button class="btn" id="yes">I agree</button><button class="btn danger" id="no">I do not agree</button></div><p class="err" id="e" hidden></p>`);
  const decide = async (decision) => {
    const r = await call({ action: 'decide', token, decision });
    if (!r.ok) { const e = document.getElementById('e'); e.hidden = false; e.textContent = 'Something went wrong. The link may have expired.'; return; }
    card(decision === 'granted' ? '<h1>Thank you</h1><p>Consent has been recorded. The student can now save their results.</p>' : '<h1>Recorded</h1><p>You did not give consent. Nothing will be saved for this student.</p>');
  };
  document.getElementById('yes').onclick = () => decide('granted');
  document.getElementById('no').onclick = () => decide('denied');
})();
