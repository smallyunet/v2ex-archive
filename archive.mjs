const $ = selector => document.querySelector(selector);
const form = $('form');
const {q, node} = form.elements;
const categories = [...$('#categories').children];
const viewer = $('dialog');
const list = $('#entries');
let archive;

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(label, url) {
  const a = el('a', label);
  a.href = url;
  return a;
}

function address({type, year, node, q}, id) {
  const params = new URLSearchParams();
  if (type !== 'topics') params.set('type', type);
  if (year) params.set('year', year);
  if (node) params.set('node', node);
  if (q) params.set('q', q);
  return location.pathname + (params.toString() ? '?' + params : '') + (id ? '#' + id : '');
}

const topicId = row => row.url.split('/t/')[1].split('#')[0];
function anchor(row, type) {
  const key = type === 'replies' ? '-' + row.date.slice(0, 19).replace(/\D/g, '') : '';
  return type.slice(0, -1) + '-' + topicId(row) + key;
}

function gallery(row) {
  const group = el('div', '', 'gallery');
  for (const [i, path] of (row.images || []).entries()) {
    const a = link('', path);
    const img = el('img');
    img.src = path.replace(/\.\w+$/, '.webp');
    img.alt = row.title + ' 配图 ' + (i + 1);
    img.loading = 'lazy';
    a.append(img);
    group.append(a);
  }
  return group;
}

function topic(article, row) {
  const heading = el('h2');
  article.append(heading);
  if (!row.body) {
    heading.textContent = row.title;
    article.append(el('p', row.notice, 'preview'));
    return;
  }
  const full = el('div', '', 'full');
  // Only pre-sanitized archive markup is rendered as HTML.
  full.innerHTML = row.body.html;
  const text = row.body.text;
  if (text.length <= 110 && !full.querySelector('pre, table, ul, ol')) {
    heading.textContent = row.title;
    article.append(full, gallery(row));
    return;
  }
  const title = el('button', row.title);
  heading.append(title);
  const excerpt = el('p', Array.from(text).slice(0, 105).join('') + (text.length > 105 ? '…' : ''), 'preview');
  const actions = el('div', '', 'actions');
  const toggle = el('button');
  const expand = open => {
    excerpt.hidden = open;
    full.hidden = !open;
    title.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起全文 ↑' : '展开全文 ↓';
  };
  title.onclick = toggle.onclick = () => {
    expand(full.hidden);
    if (full.hidden && heading.getBoundingClientRect().top < 0) article.scrollIntoView();
  };
  expand(location.hash === '#' + article.id);
  actions.append(toggle);
  article.append(excerpt, full, gallery(row), actions);
}

function reply(article, row, url) {
  const reference = el('div', '', 'context');
  reference.append(link(row.title, url), '　@' + row.author);
  if (row.context || row.prior) {
    const details = el('details');
    details.append(el('summary', row.prior ? '查看相关发言' : '原帖摘录'));
    if (row.context) details.append(el('p', row.context));
    if (row.prior) details.append(el('p', '#' + row.prior.floor + ' @' + row.prior.name + '　' + row.prior.text));
    reference.append(details);
  }
  const body = el('p', '', 'reply');
  for (const piece of row.text.split(/(https?:\/\/[\x21-\x7e]+)/g)) {
    body.append(/^https?:/.test(piece) ? link(piece, piece) : piece);
  }
  article.append(reference, body, gallery(row));
}

function entry(row, type, related) {
  const article = el('article');
  article.id = anchor(row, type);
  const base = 'https://www.v2ex.com/t/' + topicId(row);
  const meta = el('header', '', 'meta');
  const stamp = link('', address({type}, article.id));
  stamp.title = '此条归档的永久链接';
  const time = el('time');
  time.append(el('span', row.date.slice(0, 4) + '.', 'date-year'), row.date.slice(5, 10).replace('-', '.'));
  time.dateTime = row.date.replace(' ', 'T').replace(' ', '');
  time.title = row.date;
  stamp.append(time);
  meta.append(stamp, el('span', row.node));
  if (type === 'favorites') meta.append(el('span', '@' + row.author));
  if (type !== 'replies') meta.append(el('span', row.replies + ' 回复' + (row.votes ? ' · ' + row.votes + ' 票' : '')));
  if (row.floor) meta.append(el('span', '#' + row.floor));
  const source = row.replyId ? base + (row.page ? '?p=' + row.page : '') + '#' + row.replyId : base;
  meta.append(link(row.replyId ? '原回复 ↗' : '原帖 ↗', source));
  article.append(meta);
  if (type === 'replies') {
    reply(article, row, base);
    if (related.length > 1) {
      const actions = el('div', '同帖回复', 'actions');
      related.forEach((other, i) => actions.append(other === row ? String(i+1) : link(String(i+1), address({type}, anchor(other, type)))));
      article.append(actions);
    }
  } else topic(article, row);
  return article;
}

function render() {
  const params = new URLSearchParams(location.search);
  const type = categories.find(a => a.dataset.category === params.get('type'))?.dataset.category || 'topics';
  const rows = archive[type];
  const years = [...new Set(rows.map(row => row.date.slice(0, 4)))].sort().reverse();
  const nodes = [...new Set(rows.map(row => row.node))].sort((a,b) => a.localeCompare(b, 'zh-CN'));
  const target = location.hash && rows.find(row => anchor(row, type) === location.hash.slice(1));
  const year = target ? target.date.slice(0, 4) :
    (years.includes(params.get('year')) ? params.get('year') : years[0]);
  form.dataset.year = year;
  const activeNode = nodes.includes(params.get('node')) ? params.get('node') : '';
  if (q.value !== (params.get('q') || '')) q.value = params.get('q') || '';
  if (node.dataset.type !== type) {
    node.replaceChildren(new Option('全部节点', ''), ...nodes.map(n => new Option(n, n)));
    node.dataset.type = type;
  }
  node.value = activeNode;
  form.querySelector('button').hidden = !(activeNode || q.value);
  for (const a of categories) {
    a.querySelector('small').textContent = archive[a.dataset.category].length;
    if (a.dataset.category === type) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('#years').replaceChildren(...years.map(value => {
    const a = link(value, address({type, year:value, q:q.value, node:activeNode}));
    a.append(el('small', String(rows.filter(row => row.date.startsWith(value)).length)));
    if (year === value) a.setAttribute('aria-current', 'page');
    return a;
  }));
  const tab = $('#years [aria-current]');
  if (tab.getBoundingClientRect().right > $('#years').getBoundingClientRect().right || tab.getBoundingClientRect().left < $('#years').getBoundingClientRect().left) {
    tab.scrollIntoView({inline:'nearest', block:'nearest'});
  }
  const terms = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = rows.filter(row => {
    if (!row.date.startsWith(year) || (activeNode && row.node !== activeNode)) return false;
    const text = [row.title, row.text, row.body?.text, row.author, row.node, row.context, row.prior?.text].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const groups = new Map();
  if (type === 'replies') for (const row of rows) {
    const key = topicId(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  list.replaceChildren(...matches.map(row => entry(row, type, groups.get(topicId(row)))));
  $('#status').textContent = !matches.length ? '没有匹配的记录' :
    [matches.length !== rows.length ? '共 ' + matches.length + ' 条' : '', type === 'favorites' ? '日期为原帖发布时间' : ''].filter(Boolean).join(' · ');
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

function filter() {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', address({type:params.get('type') || 'topics', year:form.dataset.year, node:node.value, q:q.value}));
  render();
}
form.onsubmit = e => { e.preventDefault(); filter(); };
form.onreset = e => {
  e.preventDefault();
  history.replaceState(null, '', address({type:node.dataset.type, year:form.dataset.year}));
  render();
  q.focus();
};
q.oninput = e => { if (!e.isComposing) filter(); };
q.oncompositionend = filter;
node.onchange = filter;
document.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.closest('.gallery')) {
    e.preventDefault();
    viewer.querySelector('img').src = viewer.querySelector('a').href = a.href;
    viewer.showModal();
  } else if (a.matches('nav a, .actions a')) {
    e.preventDefault();
    const isYear = a.closest('#years');
    if (a.closest('.rail') && matchMedia('(min-width: 960px)').matches) window.scrollTo(0, 0);
    history.pushState(null, '', a.href);
    render();
    if (isYear) $('#years [aria-current]').focus({preventScroll:true});
  }
});
viewer.onclick = e => { if (e.target === viewer || e.target.matches('button')) viewer.close(); };
$('#top').onclick = () => window.scrollTo(0, 0);
try {
  const response = await fetch('./archive.json?v=2');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  archive = await response.json();
  render();
  form.hidden = false;
  window.addEventListener('popstate', render);
} catch (error) {
  console.error(error);
  $('#status').textContent = '归档加载失败，请刷新页面后重试。';
}
