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

function start() {
  retrying = false;
  const t = new TikTokLiveConnection(USER, {});

  t.on(WebcastEvent.GIFT, (d) => {
    const type = d.giftType ?? (d.giftDetails && d.giftDetails.giftType);
    if (type === 1 && d.repeatEnd === false) return; // seri sürerken sayma
    const name = IDS[d.giftId] || d.giftName || (d.giftDetails && d.giftDetails.giftName);
    console.log('HEDİYE:', name, 'x' + d.repeatCount, 'id=' + d.giftId, 'coin=' + (d.diamondCount ?? (d.giftDetails && d.giftDetails.diamondCount)));
    send({ type: 'gift', user: d.user.uniqueId, gift: name, count: d.repeatCount || 1 });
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
