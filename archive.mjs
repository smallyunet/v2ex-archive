const categories = [...document.querySelectorAll('[data-category]')];
const form = document.querySelector('#filters');
const filterPanel = form.closest('.filter-panel');
const { q: search, year, node } = form.elements;
const list = document.querySelector('#entries');
const section = document.querySelector('#records');
const status = document.querySelector('#results-count');
const heading = document.querySelector('#results-title');
const template = document.querySelector('#entry-template');
let archive;

function readLocation() {
  const params = new URLSearchParams(location.search);
  const type = categories.some(link => link.dataset.category === params.get('type'))
    ? params.get('type') : 'topics';
  return {
    type,
    q: params.get('q') ?? '',
    year: params.get('year') ?? '',
    node: params.get('node') ?? '',
  };
}

function stateURL(state) {
  const params = new URLSearchParams();
  if (state.type !== 'topics') params.set('type', state.type);
  if (state.q) params.set('q', state.q);
  if (state.year) params.set('year', state.year);
  if (state.node) params.set('node', state.node);
  const query = params.toString();
  return location.pathname + (query ? '?' + query : '');
}

function setOptions(select, label, values, activeValue) {
  select.replaceChildren(new Option(label, ''), ...values.map(value => new Option(value, value)));
  select.value = values.includes(activeValue) ? activeValue : '';
}

function entryElement(record, type) {
  const entry = template.content.cloneNode(true);
  const time = entry.querySelector('time');
  const date = record.date.slice(0, 10);
  time.dateTime = record.date.replace(' ', 'T').replace(' ', '');
  time.textContent = date;
  time.title = record.date;
  entry.querySelector('.node').textContent = record.node;
  const author = entry.querySelector('.entry-author');
  author.hidden = type === 'topics';
  author.textContent = type === 'replies' ? '原帖作者 @' + record.author : '@' + record.author;

  const topicLink = entry.querySelector('.topic-link');
  topicLink.href = record.url;
  topicLink.textContent = record.title;
  const body = entry.querySelector('.reply-body');
  const count = entry.querySelector('.reply-count');
  if (type === 'replies') {
    body.textContent = record.text;
    body.hidden = false;
  } else {
    count.textContent = record.replies + ' 条回复' + (record.votes ? ' · ' + record.votes + ' 票' : '');
    count.hidden = false;
  }
  if (type === 'topics') {
    if (record.body) {
      const details = entry.querySelector('.topic-body');
      details.hidden = false;
      const content = details.querySelector('.topic-content');
      // The archived markup is sanitized before it is added to archive.json.
      content.innerHTML = record.body.html;
    } else {
      entry.querySelector('.body-unavailable').hidden = false;
    }
  }
  return entry;
}

function render({ replace = false, focus = false } = {}) {
  const state = readLocation();
  const rows = archive[state.type];
  for (const link of categories) {
    if (link.dataset.category === state.type) {
      link.setAttribute('aria-current', 'page');
      heading.textContent = link.firstElementChild.textContent;
    } else {
      link.removeAttribute('aria-current');
    }
  }
  const years = [...new Set(rows.map(row => row.date.slice(0, 4)))].sort().reverse();
  const nodes = [...new Set(rows.map(row => row.node))].sort((a, b) => a.localeCompare(b, 'zh-Hans'));
  if (search.value !== state.q) search.value = state.q;
  setOptions(year, '全部年份', years, state.year);
  setOptions(node, '全部节点', nodes, state.node);
  state.year = year.value;
  state.node = node.value;

  const terms = state.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = rows.filter(row => {
    if (state.year && !row.date.startsWith(state.year + '-')) return false;
    if (state.node && row.node !== state.node) return false;
    const searchable = [row.title, row.text, row.body?.text, row.author, row.node].join(' ').toLowerCase();
    return terms.every(term => searchable.includes(term));
  });

  if (replace) history.replaceState(null, '', stateURL(state) + location.hash);
  list.replaceChildren(...matches.map(row => entryElement(row, state.type)));
  status.textContent = matches.length ? '共 ' + matches.length + ' 条' : '没有符合条件的记录';
  if (focus) section.focus();
}

function applyFilters() {
  const state = { ...readLocation(), q: search.value, year: year.value, node: node.value };
  history.replaceState(null, '', stateURL(state));
  render();
}

try {
  const response = await fetch('./archive.json');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  archive = await response.json();
  render({ replace: true });
  filterPanel.hidden = false;
  const initialState = readLocation();
  filterPanel.open = Boolean(initialState.q || initialState.year || initialState.node);

  search.addEventListener('input', event => {
    if (!event.isComposing) applyFilters();
  });
  search.addEventListener('compositionend', applyFilters);
  year.addEventListener('change', applyFilters);
  node.addEventListener('change', applyFilters);
  form.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  });
  form.addEventListener('reset', event => {
    event.preventDefault();
    history.replaceState(null, '', stateURL({ type: readLocation().type }));
    render();
    search.focus();
  });

  for (const link of categories) {
    link.addEventListener('click', event => {
      if (event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null, '', link.href);
      render({ focus: true });
    });
  }
  window.addEventListener('popstate', () => render());
} catch (error) {
  console.error(error);
  status.textContent = '归档加载失败，请刷新页面后重试。';
}
