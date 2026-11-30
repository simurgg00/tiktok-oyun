const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

const app = express();
app.use(express.static('public'));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const send = (o) => {
  const m = JSON.stringify(o);
  wss.clients.forEach((c) => { if (c.readyState === 1) c.send(m); });
};

// Hediye numarası -> oyundaki ad. Eksikleri loglardan öğrenip buraya ekleriz.
const IDS = { 5655: 'Gül', 5269: 'TikTok' };

const USER = process.env.TIKTOK_USER;
let retrying = false;
const streaks = {}; // kişi+hediye -> son seri sayısı

function start() {
  retrying = false;
  const t = new TikTokLiveConnection(USER, {});

  t.on(WebcastEvent.GIFT, (d) => {
    const name = IDS[d.giftId] || d.giftName || (d.giftDetails && d.giftDetails.giftName);
    const rc = d.repeatCount || 1;
    const key = d.user.uniqueId + ':' + d.giftId;
    const now = Date.now();
    const prev = streaks[key] && now - streaks[key].t < 15000 ? streaks[key] : null;
    let add;
    if (d.repeatEnd) {
      add = prev && prev.n === rc ? 0 : rc;   // seri bitti, zaten sayıldıysa tekrar sayma
      delete streaks[key];
    } else {
      add = prev && rc > prev.n ? rc - prev.n : rc;  // sadece artışı say
      streaks[key] = { n: rc, t: now };
    }
    console.log('HEDİYE:', name, 'x' + rc, 'id=' + d.giftId, 'bitti=' + d.repeatEnd, 'eklenen=' + add);
    if (add > 0) send({ type: 'gift', user: d.user.uniqueId, gift: name, count: add });
  });

  t.on(WebcastEvent.LIKE, (d) => {
    send({ type: 'like', user: d.user.uniqueId, count: d.likeCount || 1 });
  });

  const retry = () => {
    if (retrying) return;
    retrying = true;
    setTimeout(start, 15000);
  };
  t.on(ControlEvent.DISCONNECTED, retry);

  t.connect()
    .then(() => console.log('TikTok bağlandı:', USER))
    .catch((e) => { console.log('Bağlantı hatası:', e.message || e); retry(); });
}

if (USER) start(); else console.log('TIKTOK_USER tanımlı değil');

server.listen(process.env.PORT || 3000, () => console.log('Sunucu hazır'));
