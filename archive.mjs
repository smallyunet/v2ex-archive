const PAGE_SIZE = 20;
const categories = [...document.querySelectorAll('[data-category]')];
const form = document.querySelector('#filters');
const { q: search, year, node } = form.elements;
const list = document.querySelector('#entries');
const section = document.querySelector('#records');
const status = document.querySelector('#results-count');
const heading = document.querySelector('#results-title');
const pagination = document.querySelector('#pagination');
const template = document.querySelector('#entry-template');
const pageLinks = [...pagination.querySelectorAll('[data-step]')];
let archive;

function readLocation() {
  const params = new URLSearchParams(location.search);
  const type = categories.some(link => link.dataset.category === params.get('type'))
    ? params.get('type') : 'topics';
  const page = Number(params.get('page'));
  return {
    type,
    q: params.get('q') ?? '',
    year: params.get('year') ?? '',
    node: params.get('node') ?? '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

function stateURL(state) {
  const params = new URLSearchParams();
  if (state.type !== 'topics') params.set('type', state.type);
  if (state.q) params.set('q', state.q);
  if (state.year) params.set('year', state.year);
  if (state.node) params.set('node', state.node);
  if (state.page > 1) params.set('page', state.page);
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
  topicLink.firstElementChild.textContent = record.title;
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

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages);
  if (replace || state.page !== readLocation().page) history.replaceState(null, '', stateURL(state));
  const offset = (state.page - 1) * PAGE_SIZE;
  list.replaceChildren(...matches.slice(offset, offset + PAGE_SIZE).map(row => entryElement(row, state.type)));
  status.textContent = matches.length
    ? '第 ' + (offset + 1) + '–' + Math.min(offset + PAGE_SIZE, matches.length) + ' 条，共 ' + matches.length + ' 条'
    : '没有符合条件的记录';
  pagination.hidden = pages === 1;
  document.querySelector('#page-number').textContent = state.page + ' / ' + pages;
  for (const link of pageLinks) {
    const page = state.page + Number(link.dataset.step);
    if (page < 1 || page > pages) {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    } else {
      link.href = stateURL({ ...state, page });
      link.removeAttribute('aria-disabled');
    }
  }
  if (focus) section.focus();
}

function applyFilters() {
  const state = { ...readLocation(), q: search.value, year: year.value, node: node.value, page: 1 };
  history.replaceState(null, '', stateURL(state));
  render();
}

try {
  const response = await fetch('./archive.json');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  archive = await response.json();
  render({ replace: true });
  form.hidden = false;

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

  for (const link of [...categories, ...pageLinks]) {
    link.addEventListener('click', event => {
      if (!link.hasAttribute('href') || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null, '', link.href);
      render({ focus: Boolean(link.dataset.step) || window.matchMedia('(max-width: 760px)').matches });
    });
  }
  window.addEventListener('popstate', () => render());
} catch (error) {
  console.error(error);
  status.textContent = '归档加载失败，请刷新页面后重试。';
}
