// Keep only known GET pages in this tab. Redirects from form actions are never replayed.
const pages = new Set(['/', '/dashboard', '/account', '/register', '/login', '/play/']);
function pathOf(value) {
  try {
    const url = new URL(value);
    if (url.origin === location.origin && pages.has(url.pathname)) return url.pathname;
  } catch { /* Direct visit or missing referrer. */ }
  return null;
}
export function pageBack() {
  const key = 'highway-menu-trail';
  const current = location.pathname;
  const ref = pathOf(document.referrer);
  let trail = [];
  function store() {
    try { sessionStorage.setItem(key, JSON.stringify(trail)); } catch { /* Private storage unavailable. */ }
  }
  try {
    const prior = JSON.parse(sessionStorage.getItem(key));
    if (ref && Array.isArray(prior) && prior.every(path => pages.has(path)) &&
        (prior.at(-1) === ref || prior.at(-1) === current)) trail = prior;
  } catch { /* Fall back to the known referring page. */ }
  if (!trail.length && ref && ref !== current) trail.push(ref);
  const visited = trail.lastIndexOf(current);
  if (visited >= 0) trail.length = visited + 1;
  else trail.push(current);
  trail = trail.slice(-32);
  store();
  return () => {
    trail.pop();
    const destination = trail.at(-1) ?? '/';
    if (destination === current) return;
    store();
    location.replace(destination);
  };
}
