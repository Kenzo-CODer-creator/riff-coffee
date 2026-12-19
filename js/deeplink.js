// Одна строка чека занимает шесть знаков, включая ведущие нули.
function encodeItem({ id, size, qty, addons }) {
  // 1 << n ставит единицу на месте добавки n. Операция | объединяет выбранные биты.
  const mask = addons.reduce((bits, n) => bits | (1 << n), 0);
  return id + size.toLowerCase() + qty + mask.toString(36).padStart(2, '0');
}

function botLink(start) {
  return 'https://t.me/' + SITE_CONFIG.brand.botUsername + '?start=' + start;
}

function orderLink(cart) {
  const payload = 'o_' + cart.map(encodeItem).join('-');
  const paste = payload.length > 64;
  return { paste, url: botLink(paste ? 'o_paste' : payload) };
}
