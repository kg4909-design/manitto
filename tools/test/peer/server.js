// 시험용 PeerJS 중개 서버 (학교 밖 인터넷 없이 시험하려고 내 컴퓨터에서 띄워요)
const mod = process.env.PEER_MODULE || '/tmp/pj/node_modules/peer';
const { PeerServer } = require(mod);
PeerServer({ port: +(process.env.PEER_PORT || 9000), host: '127.0.0.1', path: '/' });
console.log('peer server up');
