'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const { brand, menuItems, sizes, addons, specs } = SITE_CONFIG;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const money = value => value.toLocaleString('ru-RU') + ' ₽';
const findItem = id => menuItems.find(item => item.id === id);
const builder = $('#builder');
const basket = $('#basket');
const form = $('#builder form');
const storageKey = brand.brandName + ':cart:v1';
let currentItem;
let cart = [];
let toastTimer;
let manualReceipt = false;

// Создаём узлы через textContent, чтобы кавычки и знаки < в названиях оставались текстом.
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyConfig() {
  document.title = brand.brandName + ' — ' + brand.tagline;
  $$('[data-config]').forEach(node => {
    node.textContent = node.dataset.config.split('.').reduce((value, key) => value[key], SITE_CONFIG);
  });
  $$('.quiz').forEach(link => link.href = botLink('quiz'));
  const { phone, socials } = SITE_CONFIG.contacts;
  if (phone) $('.contacts').append(element('span', phone));
  for (const { name, url } of socials) {
    const link = element('a', name);
    link.href = url;
    $('.contacts').append(link);
  }

  const strip = element('p');
  const metrics = [brand.brandName, brand.logoSubtext, specs.pressure + ' BAR',
    specs.temperature + '°C', specs.seconds + ' SEC', specs.dose + ' Г'];
  for (const value of [...metrics, ...metrics]) strip.append(element('span', value));
  const copy = strip.cloneNode(true);
  copy.setAttribute('aria-hidden', 'true');
  $('.ticker div').append(strip, copy);
}

function scrollToChapter(hash, smooth = false) {
  // При pin высоту прокрутки держит обёртка, поэтому переходим к ней.
  const section = document.getElementById(hash.slice(1));
  if (!section?.matches('main section')) return;
  // Пока идёт плавная прокрутка, браузер успеет декодировать первый ряд фотографий.
  if (hash === '#menu') {
    Array.from(section.querySelectorAll('.card:not([hidden]) img')).slice(0, 4)
      .forEach(image => image.decode().catch(() => {}));
  }
  const target = section.closest('.pin-spacer') || section;
  const offset = hash === '#menu' ? $('.header').offsetHeight : 0;
  window.scrollTo({
    top: target.getBoundingClientRect().top + scrollY - offset,
    behavior: smooth && !motionPreference.matches ? 'smooth' : 'instant',
  });
}

function navigation() {
  const header = $('.header');
  const toggle = $('.nav-toggle');
  function showNav(open) {
    header.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
  }
  toggle.onclick = () => showNav(!header.classList.contains('open'));
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) showNav(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('open')) {
      showNav(false);
      toggle.focus();
    }
  });
  const visibility = new IntersectionObserver(([entry]) => {
    header.classList.toggle('solid', !entry.isIntersecting);
  });
  visibility.observe($('.eyebrow'));
  $$('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (basket.open) basket.close();
      showNav(false);
      scrollToChapter(link.hash, true);
      history.replaceState(null, '', link.hash);
    });
  });
}

function photo(item) {
  const image = new Image();
  image.loading = 'lazy';
  image.alt = item.name;
  image.src = item.image;
  return image;
}

// Пять точек передают интенсивность. Для экранного диктора указываем значение словами.
function tasteScale(name, level) {
  const scale = element('span', name, 'scale');
  scale.setAttribute('aria-label', name + ' ' + level + ' из 5');
  for (let n = 1; n <= 5; n++) scale.append(element('i', '', n <= level ? 'filled' : ''));
  return scale;
}

function drinkCard(item) {
  const card = element('button', undefined, 'card');
  card.setAttribute('aria-haspopup', 'dialog');
  const cover = element('span', undefined, 'cover');
  cover.append(photo(item), element('small', item.id), element('span', 'Ваш вкус', 'badge'));
  const scales = element('span', undefined, 'scales');
  scales.append(tasteScale('Крепость', item.strength), tasteScale('Сладость', item.sweetness));
  const order = element('span', undefined, 'card-order');
  order.append(element('strong', 'от ' + money(item.prices[0])), element('span', 'Настроить →', 'choose'));
  card.append(cover, element('b', item.name), element('span', item.notes, 'notes'), scales, order);
  card.onclick = () => configure(item);
  return card;
}

function renderMenu() {
  const cards = menuItems.map(drinkCard);
  let filter = 'all';
  let mood = null;
  function refresh() {
    const matches = [];
    const others = [];
    menuItems.forEach((item, index) => {
      const card = cards[index];
      const match = mood?.items.includes(item.id) || false;
      card.hidden = filter !== 'all' && !item.categories.includes(filter);
      card.classList.toggle('match', match);
      (match ? matches : others).push(card);
    });
    // Переставляем существующие элементы, чтобы порядок табуляции совпадал с экраном.
    $('.catalog').replaceChildren(...matches, ...others);
    $$('.filters button').forEach(button => button.setAttribute('aria-pressed', button.dataset.filter === filter));
    $$('.moods button').forEach((button, i) => button.setAttribute('aria-pressed', SITE_CONFIG.moods[i] === mood));
    $('.matches').textContent = mood ? 'Сначала показываем подходящие напитки · ' + matches.length : '';
  }
  for (const option of SITE_CONFIG.moods) {
    const chip = element('button', option.title);
    chip.onclick = () => {
      filter = 'all';
      mood = mood === option ? null : option;
      refresh();
    };
    $('.moods').append(chip);
  }
  $$('.filters button').forEach(button => {
    button.onclick = () => {
      filter = button.dataset.filter;
      mood = null;
      refresh();
    };
  });
  refresh();
}

// Быстрый заказ сразу добавляет M без добавок. Цена и объём совпадают с конструктором.
function renderHits() {
  const m = sizes.indexOf('M');
  for (const item of SITE_CONFIG.hits.map(findItem).filter(Boolean)) {
    const hit = element('button', undefined, 'hit');
    const info = element('span');
    info.append(element('b', item.name), element('small', item.volumes[m] + ' мл · ' + money(item.prices[m])));
    hit.append(photo(item), info, element('span', '+'));
    hit.setAttribute('aria-label', 'Добавить ' + item.name + ' M за ' + money(item.prices[m]));
    hit.onclick = () => {
      cart.push({ id: item.id, size: 'M', qty: 1, addons: [] });
      updateCart();
      $('.quantity button:nth-child(3)').focus({ preventScroll: true });
    };
    $('.hits').append(hit);
  }
}

// В корзине хранятся только идентификаторы. При изменении конфига цены обновятся сами.
function unitPrice(row) {
  const base = findItem(row.id).prices[sizes.indexOf(row.size)];
  return row.addons.reduce((price, i) => price + addons[i].price, base);
}
const total = () => cart.reduce((sum, row) => sum + unitPrice(row) * row.qty, 0);
const extras = row => row.addons.map(i => addons[i].name).join(', ');
function selection() {
  const values = new FormData(form);
  return { id: currentItem.id, size: values.get('size'), qty: 1, addons: values.getAll('addon').map(Number) };
}
function configure(item) {
  currentItem = item;
  $('.product-photo').replaceChildren(photo(item));
  $('#drink-name').textContent = item.name;
  $('.description').textContent = item.description;
  form.reset();
  $('.sizes').replaceChildren(...sizes.map((size, i) => {
    const label = element('label');
    const input = element('input');
    Object.assign(input, { type: 'radio', name: 'size', value: size, checked: i === 0 });
    label.append(input, element('b', size), element('span', item.volumes[i] + ' мл'));
    return label;
  }));
  form.onchange();
  builder.showModal();
  $('.options').scrollTop = 0;
}

function setupBuilder() {
  addons.forEach(({ name, price }, index) => {
    const label = element('label');
    const input = element('input');
    Object.assign(input, { type: 'checkbox', name: 'addon', value: index });
    label.append(input, name, element('span', '+' + money(price)));
    $('.addons').append(label);
  });
  form.onchange = () => $('#price').value = money(unitPrice(selection()));
  form.onsubmit = event => {
    event.preventDefault();
    const row = selection();
    // В ссылке на количество выделена одна цифра. Десятый стакан начнёт новую строку.
    const same = cart.find(line => line.qty < 9 && row.id === line.id &&
      row.size === line.size && row.addons.join() === line.addons.join());
    if (same) same.qty++;
    else cart.push(row);
    builder.close();
    updateCart();
    basket.showModal();
    $('.rows').scrollTop = $('.rows').scrollHeight;
  };
  $$('dialog').forEach(dialog => {
    dialog.querySelector('.dismiss').onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    };
  });
}

function cartRow(row, index) {
  const line = element('div', undefined, 'row');
  const top = element('div', undefined, 'row-top');
  const item = findItem(row.id);
  top.append(element('b', item.name), element('strong', money(unitPrice(row) * row.qty)));
  const volume = item.volumes[sizes.indexOf(row.size)];
  line.append(top, element('p', [row.size, volume + ' мл', extras(row)].filter(Boolean).join(' · ')));
  const quantity = element('div', undefined, 'quantity');
  function action(label, symbol, delta) {
    const button = element('button', symbol);
    button.setAttribute('aria-label', label + ' — ' + item.name);
    button.disabled = delta === 1 && row.qty === 9;
    button.onclick = () => {
      if (delta) row.qty += delta;
      if (!delta || !row.qty) cart.splice(index, 1);
      updateCart();
      const next = $$('.quantity')[Math.min(index, cart.length - 1)];
      (next?.querySelectorAll('button')[delta === 1 && row.qty < 9 ? 1 : 0] || $('.empty a')).focus({ preventScroll: true });
    };
    return button;
  }
  const remove = action('Удалить', '', 0);
  remove.innerHTML = '<svg aria-hidden="true"><use href="#trash"/></svg>';
  quantity.append(action('Уменьшить', '−', -1), element('span', row.qty), action('Увеличить', '+', 1), remove);
  line.append(quantity);
  return line;
}

function updateCart() {
  const count = cart.reduce((sum, row) => sum + row.qty, 0);
  $('#count').textContent = count;
  $('.basket-toggle').setAttribute('aria-label', 'Корзина, напитков ' + count);
  $('.rows').replaceChildren(...cart.map(cartRow));
  $('.summary').hidden = $('.rows').hidden = !count;
  $('.empty').hidden = Boolean(count);
  $('textarea').hidden = true;
  manualReceipt = false;
  $('#total').value = money(total());
  $('#checkout').href = orderLink(cart).url;
  try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* Приватный режим */ }
}

function receipt() {
  return [brand.brandName, ...cart.map(row => {
    const line = findItem(row.id).name + ' · ' + row.size + ' × ' + row.qty + ' — ' + money(unitPrice(row) * row.qty);
    return row.addons.length ? line + '\n  + ' + extras(row) : line;
  }), 'Итого: ' + money(total())].join('\n');
}

function toast(message) {
  $('.toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.toast').textContent = '', 3500);
}

async function copyReceipt(paste = false) {
  const text = receipt();
  const field = $('textarea');
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Без доступа к Clipboard API оставляем выделенный чек для копирования вручную.
    field.hidden = false;
    field.value = text;
    field.select();
    if (!document.execCommand?.('copy')) {
      toast('Выделили чек. Скопируйте его вручную.');
      return false;
    }
  }
  field.hidden = true;
  toast(paste ? 'Чек скопирован. Вставьте его в чат с ботом.' : 'Чек скопирован');
  return true;
}

function setupCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) cart = saved.filter(row => row && findItem(row.id) &&
      sizes.includes(row.size) && Number.isInteger(row.qty) && row.qty >= 1 && row.qty <= 9 &&
      Array.isArray(row.addons) && row.addons.every(i => Number.isInteger(i) && addons[i]));
  } catch { /* Если хранилище недоступно, корзина работает до обновления страницы. */ }
  updateCart();
  $('.basket-toggle').onclick = () => basket.showModal();
  $('#copy-bill').onclick = () => copyReceipt();
  $('#checkout').onclick = async event => {
    const { paste, url } = orderLink(cart);
    if (!paste || manualReceipt) return;
    event.preventDefault();
    // Перед переходом даём прочитать подсказку. В текущей вкладке нет блокировки всплывающих окон.
    if (await copyReceipt(true)) {
      setTimeout(() => {
        if (basket.open && orderLink(cart).url === url) location.assign(url);
      }, 900);
    } else {
      manualReceipt = true;
    }
  };
}

document.addEventListener('DOMContentLoaded', () => {
  applyConfig();
  navigation();
  renderMenu();
  setupBuilder();
  renderHits();
  setupCart();
});
