const $ = (selector) => document.querySelector(selector);
const { productions, icons, statuses } = await fetch('catalog.json').then((r) => r.json());
const icon = (name) => icons[name] || '';
const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const categories = {
  all: ['All materials', 'layers'],
  development: [
    'Development & Pitch Bible',
    'book-open',
    'Series pitches, biographies, creative direction and development notes',
  ],
  designs: ['Character Designs', 'pencil-ruler', 'Sketches, design iterations and color studies'],
  models: [
    'Model Sheets',
    'scan-face',
    'Turnarounds, expressions, mouth shapes, poses, scale charts and palettes',
  ],
  backgrounds: [
    'Backgrounds & Props',
    'trees',
    'Homes, classrooms, neighborhood studies, props and technology references',
  ],
  boards: ['Storyboards & Animatics', 'clapperboard', 'Episode boards, scene timing and animatic revisions'],
  voices: ['Voice Library', 'mic', 'Brazilian Portuguese dialogue, auditions and voice performances'],
  unused: ['Unused Concepts', 'archive', 'Discarded designs, episode ideas and creative decision notes'],
};
const views = { archive: 'Production Archive', characters: 'Characters', timeline: 'Timeline' };
const query = $('#query');
const dialog = $('dialog');
let series = productions[0],
  page,
  category,
  filters,
  expanded,
  comparing,
  selected,
  list = false;
const option = (value, label, active) =>
  `<option value="${esc(value)}" ${value === active ? 'selected' : ''}>${esc(label)}</option>`;
const button = (action, label, symbol, active = false, text = '') =>
  `<button data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" class="${active ? 'active' : ''}">${icon(symbol)}${text}</button>`;
$('#frames').innerHTML = icon('gallery-vertical-end');
$('#caret').innerHTML = icon('chevron-down');
$('#magnifier').innerHTML = icon('search');
$('#series').innerHTML = productions.map((s) => option(s.id, s.title)).join('');
$('#series').onchange = (e) => {
  series = productions.find((s) => s.id === e.target.value);
  reset();
};
function reset() {
  page = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'archive';
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('current', a.hash === '#' + page));
  $('h1').textContent = views[page];
  document.title = views[page] + ' | Fora do Quadro';
  category = 'all';
  query.value = '';
  filters = {};
  selected = [];
  expanded = comparing = false;
  dialog.close();
  render();
}
function field(key, label, options) {
  return `<select aria-label="${label}" data-filter="${key}">${option('', label)}${options.map(([id, title]) => option(id, title, filters[key])).join('')}</select>`;
}
function people(a) {
  return series.characters.filter((c) => a.refs.includes(c.id));
}
function episodes(a) {
  return series.episodes.filter((e) => a.refs.includes(e.id));
}
function episode(e) {
  return [e.season && 'Season ' + e.season, e.number && 'Episode ' + e.number, e.title]
    .filter(Boolean)
    .join(' · ');
}
function matches(...values) {
  return values.flat(Infinity).join(' ').toLowerCase().includes(query.value.toLowerCase().trim());
}
function results() {
  return series.assets.filter(
    (a) =>
      (category === 'all' || a.category === category) &&
      (!filters.character || a.refs.includes(filters.character)) &&
      (!filters.status || a.status === filters.status) &&
      (!filters.medium || a.medium === filters.medium) &&
      (!filters.season || episodes(a).some((e) => String(e.season) === filters.season)) &&
      (!filters.episode || a.refs.includes(filters.episode)) &&
      matches(
        a.title,
        a.creator,
        a.description,
        a.tags,
        a.status,
        a.medium,
        a.dialogue,
        a.voiceDescription,
        a.language,
        a.date,
        a.decision,
        categories[a.category][0],
        people(a).map((c) => c.name),
        episodes(a).map(episode),
      ),
  );
}
function badge(a) {
  return `<span class="badge" data-status="${a.status}">${a.status}</span>`;
}
function card(a) {
  const chosen = selected.includes(a);
  const preview =
    a.medium === 'image'
      ? `<img src="${a.file}" alt="${esc(a.description)}" loading="lazy">`
      : icon({ video: 'film', audio: 'music', document: 'file-text' }[a.medium]);
  return `<button class="card ${chosen ? 'chosen' : ''}" data-id="${a.id}" ${comparing ? 'aria-pressed="' + chosen + '"' : ''}>
    <span class="sheet">${preview}<span class="expand">${icon(comparing ? (chosen ? 'check' : 'columns-2') : 'expand')}</span></span>
    <span class="caption"><span class="line"><strong>${esc(a.title)}</strong>${badge(a)}</span>
    <small>${categories[a.category][0]} <i>·</i> v${a.version}${a.panel ? ' · Panel ' + a.panel : ''}</small></span></button>`;
}
function gallery(items) {
  return `<div class="gallery ${list ? 'list' : ''}">${items.map(card).join('')}</div>`;
}
function empty(title, message, clear = false) {
  return `<div class="empty">${icon('folder-open')}<h3>${title}</h3>${message}${clear ? button('clear', 'Clear search and filters', '', '', 'Clear search and filters') : ''}</div>`;
}
const date = (a) => (a.date && a.date !== 'TBD' ? a.date : 'Undated');
function render() {
  const { assets, characters } = series;
  const items = results();
  const filtered = query.value || Object.values(filters).some(Boolean);
  const sidebar = $('aside').scrollLeft;
  $('aside').innerHTML =
    '<h4>Collections</h4>' +
    Object.entries(categories)
      .map(([key, [title, symbol]]) =>
        button(
          'category:' + key,
          title,
          symbol,
          page === 'archive' && key === category,
          `${title}<span class="count">${assets.filter((a) => key === 'all' || a.category === key).length}</span>`,
        ),
      )
      .join('');
  $('aside').scrollLeft = sidebar;
  const scope = characters.find((c) => c.id === filters.character);
  const title =
    page === 'characters'
      ? 'Character registry'
      : page === 'timeline'
        ? 'Production history'
        : categories[category][0];
  $('#tools').innerHTML =
    `<h2>${title} ${page === 'archive' ? '<span>' + items.length + '</span>' : ''}</h2>` +
    (page === 'archive'
      ? `<div class="actions">
    ${button('filters', 'Filters', 'sliders-horizontal', expanded || Object.values(filters).some(Boolean), 'Filters')}
    ${button('compare', 'Compare', 'columns-2', comparing, 'Compare')}
    <div class="switch">${button('grid', 'Grid view', 'layout-grid', !list)}${button('list', 'List view', 'list', list)}</div></div>`
      : '');
  const seasons = [...new Set(series.episodes.map((e) => e.season).filter(Boolean))];
  $('#filters').innerHTML =
    (expanded
      ? `<div class="fields">
    ${field(
      'character',
      'All characters',
      characters.map((c) => [c.id, c.name]),
    )}
    ${field(
      'status',
      'All statuses',
      statuses.map((s) => [s, s]),
    )}
    ${field(
      'medium',
      'All formats',
      ['image', 'document', 'audio', 'video'].map((s) => [s, s]),
    )}
    ${
      seasons.length
        ? field(
            'season',
            'All seasons',
            seasons.map((s) => [String(s), 'Season ' + s]),
          )
        : ''
    }
    ${
      series.episodes.length
        ? field(
            'episode',
            'All episodes',
            series.episodes
              .filter((e) => !filters.season || String(e.season) === filters.season)
              .map((e) => [e.id, episode(e)]),
          )
        : ''
    }
    ${button('clear', 'Reset filters', '', '', 'Reset')}</div>`
      : '') +
    (comparing
      ? `<div class="notice">Select two materials to compare (${selected.length}/2) ${button('compare', 'Cancel comparison', 'x')}</div>`
      : '');
  let html = '';
  if (page === 'characters') {
    const found = characters.filter((c) => matches(c.name, c.group, c.bio, c.pilot ? 'pilot' : ''));
    for (const group of new Set(found.map((c) => c.group))) {
      html +=
        `<h3>${esc(group || 'Characters')}</h3><div class="registry">` +
        found
          .filter((c) => c.group === group)
          .map(
            (c) =>
              `<button data-action="person:${c.id}"><strong>${esc(c.name)}</strong>${c.pilot ? '<small>Pilot</small>' : ''}${icon('chevron-right')}</button>`,
          )
          .join('') +
        '</div>';
    }
  } else if (page === 'timeline' || scope || category === 'boards') {
    if (scope) html += `<h3>${esc(scope.name)}${scope.pilot ? ' · Pilot' : ''}</h3><p>${esc(scope.bio)}</p>`;
    if (category === 'boards') {
      const ordered = [...series.episodes].sort((a, b) => a.season - b.season || a.number - b.number);
      for (const e of [...ordered, null]) {
        const panels = items.filter((a) => (e ? a.refs.includes(e.id) : !episodes(a).length));
        if (panels.length)
          html +=
            `<h3>${e ? esc(episode(e)) : 'Unassigned'}</h3>` +
            gallery(panels.sort((a, b) => a.panel - b.panel || a.version - b.version));
      }
    } else {
      const events = page === 'timeline' ? series.events.filter((e) => matches(e.title)) : [];
      const dates = [...new Set([...items, ...events].map(date))].sort();
      for (const d of dates) {
        html +=
          `<h3>${esc(d)}</h3>` +
          events
            .filter((e) => date(e) === d)
            .map((e) => `<p>${esc(e.title)}</p>`)
            .join('') +
          gallery(items.filter((a) => date(a) === d).sort((a, b) => a.version - b.version));
      }
    }
    if (scope && !items.length) html += empty('No matching materials', '', true);
  } else {
    if (category === 'development')
      html += [series.premise, series.audience]
        .filter(Boolean)
        .map((v) => '<p>' + esc(v) + '</p>')
        .join('');
    html += items.length ? gallery(items) : '';
  }
  $('#content').innerHTML =
    html ||
    (filtered
      ? empty('No results', 'Try another name or collection.', true)
      : empty(
          'No materials yet',
          (categories[category][2] || 'Production records') + ' will appear here when available.',
        ));
}
function media(a) {
  if (a.medium === 'image')
    return `<button class="zoom" data-action="zoom" aria-label="Toggle image zoom"><img src="${a.file}" alt="${esc(a.description)}"></button>`;
  if (a.medium === 'document') return `<iframe title="${esc(a.title)}" src="${a.file}"></iframe>`;
  return `<${a.medium} controls preload="metadata" src="${a.file}"></${a.medium}>`;
}
function inspect(items) {
  const single = items.length === 1;
  dialog.classList.remove('full');
  dialog.innerHTML = `<div class="dialogbar"><strong>${single ? esc(series.title) : 'Compare materials'}</strong>
    ${button('full', 'Toggle fullscreen', 'expand')}${button('close', 'Close', 'x')}</div>
    <div class="viewer">${items
      .map((a) => {
        const data = {
          Collection: categories[a.category][0],
          Characters: people(a)
            .map((c) => c.name)
            .join(', '),
          Episode: episodes(a).map(episode).join(', '),
          Created: date(a),
          Creator: a.creator || 'Unknown',
          Canon: a.canon,
          Language: a.language,
          Voice: a.voiceDescription,
          Panel: a.panel,
          Timing: a.timing,
          Dialogue: a.dialogue,
          Decision: a.decision,
          Tags: a.tags?.join(', '),
        };
        const related = series.assets.filter((x) => x.id === a.previous || x.previous === a.id);
        const hairIds = new Set(people(a).map((c) => c.hairReference).filter(Boolean));
        const hair = series.assets.filter((x) => x.id !== a.id && hairIds.has(x.id));
        const referenceIds = new Set(people(a).flatMap((c) => c.references));
        const references = series.assets.filter((x) => x.id !== a.id && referenceIds.has(x.id) && x.status === 'Approved');
        return `<article><div class="stage">${media(a)}</div><div class="info"><div class="line"><h2>${esc(a.title)} · v${a.version}</h2>${badge(a)}</div>
      <p>${esc(a.description)}</p><dl>${Object.entries(data)
        .filter(([, v]) => v)
        .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
        .join('')}</dl>
      <a href="${a.file}" target="_blank" rel="noopener">Open original</a>
      ${single ? hair.map((x) => button('versions:' + x.id + ':' + a.id, 'Compare with approved hair', 'columns-2', false, 'Compare with approved hair')).join('') : ''}
      ${single ? references.map((x) => button('versions:' + x.id + ':' + a.id, 'Compare with ' + x.title, 'columns-2', false, 'Compare with ' + esc(x.title))).join('') : ''}
      ${single ? related.map((x) => button('versions:' + a.id + ':' + x.id, 'Compare versions', 'columns-2', false, 'Compare with v' + x.version)).join('') : ''}</div></article>`;
      })
      .join('')}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function archive() {
  if (page !== 'archive') history.pushState(null, '', '#archive');
  reset();
}
document.addEventListener('click', (event) => {
  if (event.target.closest('a[href="#archive"]') && location.hash === '#archive') reset();
  const el = event.target.closest('button');
  if (!el) return;
  if (el.dataset.id) {
    const a = series.assets.find((a) => a.id === el.dataset.id);
    if (!comparing) return inspect([a]);
    selected = selected.includes(a) ? selected.filter((x) => x !== a) : [...selected, a];
    if (selected.length === 2) {
      inspect(selected);
      selected = [];
      comparing = false;
    }
    return render();
  }
  const [action, id, other] = el.dataset.action.split(':');
  switch (action) {
    case 'category':
      if (page !== 'archive') archive();
      category = id;
      break;
    case 'person':
      archive();
      filters.character = id;
      expanded = true;
      break;
    case 'filters':
      expanded = !expanded;
      break;
    case 'clear':
      filters = {};
      query.value = '';
      selected = [];
      break;
    case 'compare':
      comparing = !comparing;
      selected = [];
      break;
    case 'grid':
    case 'list':
      list = action === 'list';
      break;
    case 'versions':
      return inspect(
        [id, other]
          .map((key) => series.assets.find((a) => a.id === key))
          .sort((a, b) => a.version - b.version),
      );
    case 'close':
      return dialog.close();
    case 'zoom':
      return el.classList.toggle('large');
    case 'full':
      dialog.classList.toggle('full');
      if (document.fullscreenElement) document.exitFullscreen();
      else if (dialog.classList.contains('full'))
        document.documentElement.requestFullscreen?.().catch(() => {});
      return;
  }
  render();
});
dialog.onclose = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  dialog.replaceChildren();
};
$('#filters').onchange = (e) => {
  filters[e.target.dataset.filter] = e.target.value;
  if (e.target.dataset.filter === 'season') delete filters.episode;
  render();
};
query.oninput = render;
document.onkeydown = (e) => {
  if (e.key === '/' && !dialog.open && e.target !== query) {
    e.preventDefault();
    query.focus();
  }
};
window.onhashchange = reset;
if (series) reset();
else $('#content').textContent = 'No series available yet.';
