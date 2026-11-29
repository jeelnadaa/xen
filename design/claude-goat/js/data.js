/* Sample content for the prototype. Every title, name and line is original and fictional. */
window.DATA = (() => {
  const chapters = [
    { t: 0, name: 'Opening', kind: 'op' },
    { t: 92, name: 'Part A', kind: 'a' },
    { t: 1180, name: 'Part B', kind: 'b' },
    { t: 2280, name: 'Ending', kind: 'ed' },
    { t: 2402, name: 'Preview', kind: 'pv' }
  ];
  const duration = 2452;

  const episodes = [
    { n: 1, title: 'Slack Water', dur: 2441, state: 'watched', p: 1, hue: 200 },
    { n: 2, title: 'The Ferryman’s Ledger', dur: 2460, state: 'watched', p: 1, hue: 32 },
    { n: 3, title: 'Brine', dur: 2438, state: 'watched', p: 1, hue: 170 },
    { n: 4, title: 'Spring Tide', dur: 2455, state: 'watched', p: 1, hue: 260 },
    { n: 5, title: 'The Long Reflection', dur: 2452, state: 'partial', p: .41, hue: 190, current: true },
    { n: 6, title: 'Harbour Lights', dur: 2449, state: 'unwatched', p: 0, hue: 20 },
    { n: 7, title: 'Undertow', dur: 2463, state: 'unwatched', p: 0, hue: 150 },
    { gap: 8 },
    { n: 9, title: 'Lantern Season', dur: 2447, state: 'unwatched', p: 0, hue: 40 },
    { n: 10, title: 'Two Moons Over Kessel Bay', dur: 2458, state: 'unwatched', p: 0, hue: 280 },
    { n: 11, title: 'Neap', dur: 2444, state: 'unwatched', p: 0, hue: 210 },
    { n: 12, title: 'High Water Mark', dur: 2591, state: 'unwatched', p: 0, hue: 350 }
  ];

  const continueWatching = [
    { id: 'tw5', title: 'Tidewater', meta: 'S01E05 · 24:10 left', p: .41, hue: 190, t: 1002, party: false },
    { id: 'lod', title: 'Low Orbit Diner', meta: 'Film · 1:02:18 left', p: .22, hue: 300, t: 1700, scene: 'diner' },
    { id: 'pl', title: 'Paper Lanterns, live set', meta: 'Stream · watched with 3 in Xen', p: .63, hue: 40, t: 600, party: true, scene: 'lanterns' },
    { id: 'fr', title: 'Field Recordings Vol. 2', meta: 'Audio · Track 3 of 9', p: .3, hue: 160, t: 300, scene: 'audio' }
  ];

  const recent = [
    { name: '[Kelp] Tidewater - 05 (1080p HEVC 10bit) [A1B2C3].mkv', path: 'D:\\Series\\Tidewater\\Season 1\\', state: '16:42 / 40:52', when: 'Yesterday', hue: 190 },
    { name: 'Low.Orbit.Diner.2026.2160p.HDR.mkv', path: 'E:\\Films\\', state: '22% watched', when: 'Mon', hue: 300, scene: 'diner' },
    { name: 'https://video.example.org/lanterns/live.m3u8', path: 'Stream · HLS', state: 'Live', when: 'Sat', hue: 40, scene: 'lanterns' },
    { name: 'Tidewater - 04.mkv', path: 'D:\\Series\\Tidewater\\Season 1\\', state: 'Watched', when: 'Fri', hue: 260 },
    { name: 'family-trip-2025-ferry.mp4', path: 'F:\\Phone backup\\ (drive not connected)', state: 'Drive missing', when: 'Oct 30', hue: 120, missing: true }
  ];

  /* primary English + secondary Japanese, original dialogue */
  const subs = [
    [968.2, 971.0, 'You came back for the lantern.', 'ランタンを取りに戻ったのね。'],
    [971.6, 974.9, 'I came back because the water\nwas finally still.', 'ようやく水が静かになったから。'],
    [976.0, 979.3, 'It’s only still at slack tide.\nTen minutes, maybe less.', '潮止まりだけよ。十分もないわ。'],
    [980.1, 983.0, 'Then we don’t waste them.', 'だったら無駄にしない。'],
    [985.4, 988.8, 'Look — the moon’s in the water\ntwice tonight.', '見て、今夜は月が水に二つ映ってる。'],
    [989.6, 992.0, 'That’s not the moon.', 'それは月じゃない。'],
    [993.5, 997.0, 'The harbour light. Someone\nleft it on at the old station.', '港の灯りよ。旧駅に誰かが灯したまま。'],
    [998.2, 1001.4, 'Nobody’s worked that station\nsince my father.', '父の代からあの駅には誰もいない。'],
    [1002.6, 1005.8, 'Then who keeps the light?', 'じゃあ誰が灯りを守ってるの？'],
    [1007.0, 1010.1, 'Hold the line. Don’t let it\ndrift toward the pier.', 'ロープを持って。桟橋に流さないで。'],
    [1011.3, 1014.6, 'It’s pulling. The tide’s\nturning already.', '引っ張られる。もう潮が変わる。'],
    [1015.8, 1018.4, 'Count with me. One… two…', '一緒に数えて。いち、に…'],
    [1019.2, 1022.7, 'On three we let go,\nand it finds its own way.', '三で放すの。あとは自分で道を見つける。'],
    [1024.0, 1027.5, 'Will it come back?', '戻ってくる？'],
    [1028.3, 1031.9, 'Everything in this bay comes back.\nThat’s the problem.', 'この湾のものは全部戻ってくる。それが問題なの。'],
    [1033.0, 1036.2, '[distant bell]', '［遠くの鐘］'],
    [1037.4, 1040.8, 'That’s the ferry. We’re out\nof time.', 'フェリーよ。時間切れ。'],
    [1042.0, 1045.0, 'Then tomorrow. Same tide.', 'じゃあ明日。同じ潮で。']
  ];
  /* raw (unsynced) subtitle file is 2.4 s late and drifts (25 fps source vs 23.976 video) */
  const syncLines = subs.slice(0, 14).map(([a, b, t], i) => ({ i: i + 1, start: a * 1.04271 + 2.4 - 41.5, end: b * 1.04271 + 2.4 - 41.5, text: t.replace('\n', ' ') }));

  const people = [
    { id: 'me', name: 'You', c: 'var(--person-1)', ini: 'Y', role: 'Host', off: 0, ping: 0, me: true },
    { id: 'ria', name: 'Ria', c: 'var(--person-2)', ini: 'R', role: 'Co-host', off: 18, ping: 24 },
    { id: 'milo', name: 'Milo', c: 'var(--person-3)', ini: 'M', role: 'Guest', off: -42, ping: 61 },
    { id: 'jun', name: 'Jun', c: 'var(--person-4)', ini: 'J', role: 'Guest', off: 140, ping: 188, weak: true }
  ];

  const chat = [
    { sys: true, html: '<b>Ria</b> joined the party' },
    { sys: true, html: '<b>Milo</b> joined the party' },
    { who: 'ria', text: 'ok everyone has ep 5? same file check says yes for me', time: '21:02' },
    { who: 'milo', text: 'yep, green tick. jun is still downloading the subs lol', time: '21:02' },
    { sys: true, html: '<b>Jun</b> joined late, jumped to 14:55' },
    { who: 'jun', text: 'here!! sorry', time: '21:04', reacts: ['👋 2'] },
    { who: 'ria', text: 'the reflection shot at 12:40 is unreal, rewatch after', time: '21:06' },
    { sys: true, html: '<b>Milo</b> paused at 15:31 · resumed 6 s later' },
    { who: 'milo', text: 'sorry, doorbell', time: '21:07', reply: { who: 'Ria', text: 'the reflection shot at 12:40 is unreal' } }
  ];

  const queue = [
    { title: 'Tidewater S01E05 · The Long Reflection', by: 'Host', now: true, hue: 190 },
    { title: 'Tidewater S01E06 · Harbour Lights', by: 'Auto-next', hue: 20 },
    { title: 'Low Orbit Diner (2026)', by: 'Added by Ria', hue: 300, scene: 'diner' }
  ];

  const ytQualities = [
    { q: '2160p60', codec: 'AV1', size: '≈ 14 Mbps' }, { q: '1440p60', codec: 'VP9', size: '≈ 9 Mbps' },
    { q: '1080p60', codec: 'AV1', size: '≈ 5 Mbps', rec: true }, { q: '1080p', codec: 'H.264', size: '≈ 4 Mbps' },
    { q: '720p', codec: 'H.264', size: '≈ 2.5 Mbps' }, { q: 'Audio only', codec: 'Opus', size: '160 kbps' }
  ];

  const subResults = [
    { name: '[Kelp] Tidewater - 05 (1080p HEVC 10bit).en.ass', lang: 'English', match: 'Exact hash match', fps: '23.976', dl: '4.1k', rating: '9.2', lines: '1\n00:16:08,200 --> 00:16:11,000\nYou came back for the lantern.' },
    { name: 'Tidewater.S01E05.WEB.en.srt', lang: 'English', match: 'Episode match', fps: '25.000', dl: '1.9k', rating: '8.1', lines: '1\n00:16:10,600 --> 00:16:13,400\nYou came back for the lantern.', warn: 'Different frame rate: may need two-point sync' },
    { name: 'Tidewater - 05.en.sdh.srt', lang: 'English (SDH)', match: 'Title match', fps: '23.976', dl: '612', rating: '7.4', lines: '1\n00:16:08,200 --> 00:16:11,000\n[water lapping]\nYou came back for the lantern.' }
  ];

  return { chapters, duration, episodes, continueWatching, recent, subs, syncLines, people, chat, queue, ytQualities, subResults };
})();
