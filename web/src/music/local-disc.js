/**
 * 跨平台零安装「本地碟片」播放器（面向 macOS / iOS / Android 等无 SMTC 平台）：
 * - 纯浏览器 File API + URL.createObjectURL，音频文件完全在本地解码，不上传服务器；
 * - 内置轻量级纯 JS ID3v2 解析器（提取 MP3 歌名、歌手、专辑与内嵌封面 APIC）；
 * - 接入浏览器 Media Session API，联动 macOS 控制中心 / 键盘媒体键与手机锁屏控播。
 */

function stripExt(name) {
  return String(name || "未知曲目").replace(/\.[^/.]+$/, "");
}

function decodeId3Text(bytes, encoding) {
  if (!bytes.length) return "";
  try {
    if (encoding === 0) return new TextDecoder("iso-8859-1").decode(bytes).replace(/\0+$/, "");
    if (encoding === 1) {
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        return new TextDecoder("utf-16be").decode(bytes.subarray(2)).replace(/\0+$/, "");
      }
      const start = bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE ? 2 : 0;
      return new TextDecoder("utf-16le").decode(bytes.subarray(start)).replace(/\0+$/, "");
    }
    if (encoding === 2) return new TextDecoder("utf-16be").decode(bytes).replace(/\0+$/, "");
    return new TextDecoder("utf-8").decode(bytes).replace(/\0+$/, "");
  } catch {
    return "";
  }
}

async function parseId3v2(file) {
  const meta = { title: "", artist: "", album: "", coverUrl: "" };
  try {
    const headBuf = await file.slice(0, 10).arrayBuffer();
    const head = new Uint8Array(headBuf);
    if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) {
      return meta; // 非 ID3v2
    }
    const ver = head[3];
    const tagSize = ((head[6] & 0x7F) << 21) | ((head[7] & 0x7F) << 14) | ((head[8] & 0x7F) << 7) | (head[9] & 0x7F);
    const readLen = Math.min(tagSize, 1024 * 1024); // 最多读 1MB 头部防大文件卡顿
    const body = new Uint8Array(await file.slice(10, 10 + readLen).arrayBuffer());

    let off = 0;
    while (off + 10 <= body.length) {
      const id = String.fromCharCode(body[off], body[off + 1], body[off + 2], body[off + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const size = ver === 4
        ? ((body[off + 4] & 0x7F) << 21) | ((body[off + 5] & 0x7F) << 14) | ((body[off + 6] & 0x7F) << 7) | (body[off + 7] & 0x7F)
        : (body[off + 4] << 24) | (body[off + 5] << 16) | (body[off + 6] << 8) | body[off + 7];
      off += 10;
      if (size <= 0 || off + size > body.length) break;
      const frame = body.subarray(off, off + size);
      off += size;

      if (id === "TIT2" && !meta.title) meta.title = decodeId3Text(frame.subarray(1), frame[0]).trim();
      else if (id === "TPE1" && !meta.artist) meta.artist = decodeId3Text(frame.subarray(1), frame[0]).trim();
      else if (id === "TALB" && !meta.album) meta.album = decodeId3Text(frame.subarray(1), frame[0]).trim();
      else if (id === "APIC" && !meta.coverUrl && frame.length > 8) {
        const enc = frame[0];
        let p = 1;
        while (p < frame.length && frame[p] !== 0) p++;
        const mime = new TextDecoder("iso-8859-1").decode(frame.subarray(1, p)) || "image/jpeg";
        p += 2; // 跳过 \0 与 picture type
        if (enc === 1 || enc === 2) {
          while (p + 1 < frame.length && !(frame[p] === 0 && frame[p + 1] === 0)) p += 2;
          p += 2;
        } else {
          while (p < frame.length && frame[p] !== 0) p++;
          p += 1;
        }
        if (p < frame.length) {
          const blob = new Blob([frame.subarray(p)], { type: mime.startsWith("image/") ? mime : "image/jpeg" });
          meta.coverUrl = URL.createObjectURL(blob);
        }
      }
    }
  } catch {
    // 忽略异常标签，安全回退文件名
  }
  return meta;
}

export function createLocalDiscPlayer() {
  const localAudio = typeof Audio !== "undefined" ? new Audio() : null;
  if (localAudio) localAudio.preload = "metadata";

  const listeners = new Set();
  const tracks = []; // { id, title, artist, album, coverUrl, objectUrl }
  let index = -1;

  function currentTrack() {
    return index >= 0 && index < tracks.length ? tracks[index] : null;
  }

  function snapshot() {
    const cur = currentTrack();
    const playing = Boolean(localAudio && !localAudio.paused && !localAudio.ended);
    const dur = localAudio && Number.isFinite(localAudio.duration) && localAudio.duration > 0 ? localAudio.duration : 0;
    const pos = localAudio && Number.isFinite(localAudio.currentTime) ? localAudio.currentTime : 0;
    return {
      count: tracks.length,
      index,
      playing,
      title: cur?.title || "",
      artist: cur?.artist || "",
      album: cur?.album || "",
      cover: cur?.coverUrl || "",
      position: pos,
      duration: dur,
    };
  }

  function syncMediaSession() {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const cur = currentTrack();
    if (!cur) return;
    try {
      if (typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: cur.title,
          artist: cur.artist || "本地碟片",
          album: cur.album || "Closure Desk Local Disc",
          artwork: cur.coverUrl ? [{ src: cur.coverUrl }] : [],
        });
      }
      navigator.mediaSession.playbackState = localAudio && !localAudio.paused ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => void play());
      navigator.mediaSession.setActionHandler("pause", () => pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => step(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => step(1));
    } catch {
      // 部分旧浏览器不支持全部 MediaSession action
    }
  }

  function emit() {
    const snap = snapshot();
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {}
    }
  }

  function loadIndex(nextIdx, autoplay = true) {
    if (!tracks.length || !localAudio) return;
    index = ((nextIdx % tracks.length) + tracks.length) % tracks.length;
    const cur = tracks[index];
    localAudio.src = cur.objectUrl;
    localAudio.currentTime = 0;
    emit();
    if (autoplay) void play();
    else syncMediaSession();
  }

  async function play() {
    if (!localAudio || !currentTrack()) return;
    try {
      await localAudio.play();
      syncMediaSession();
      emit();
    } catch {}
  }

  function pause() {
    if (!localAudio) return;
    localAudio.pause();
    syncMediaSession();
    emit();
  }

  function toggle() {
    if (!localAudio || !tracks.length) return;
    if (index < 0) {
      loadIndex(0, true);
      return;
    }
    if (localAudio.paused || localAudio.ended) void play();
    else pause();
  }

  function step(dir) {
    if (!tracks.length) return;
    loadIndex(index < 0 ? 0 : index + dir, true);
  }

  async function addFiles(fileList, { autoplay = true } = {}) {
    const files = [...(fileList || [])].filter((f) =>
      f && ((f.type && f.type.startsWith("audio/")) || /\.(mp3|flac|wav|ogg|m4a|aac|opus)$/i.test(f.name)),
    );
    if (!files.length) return 0;

    const startIdx = tracks.length;
    for (const file of files) {
      const meta = await parseId3v2(file);
      tracks.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: meta.title || stripExt(file.name),
        artist: meta.artist || "本地音频",
        album: meta.album || "",
        coverUrl: meta.coverUrl || "",
        objectUrl: URL.createObjectURL(file),
      });
    }
    loadIndex(startIdx, autoplay);
    return files.length;
  }

  if (localAudio) {
    for (const evt of ["play", "pause", "timeupdate", "loadedmetadata", "durationchange"]) {
      localAudio.addEventListener(evt, emit);
    }
    localAudio.addEventListener("ended", () => {
      if (tracks.length > 1) step(1);
      else emit();
    });
  }

  return {
    get state() { return snapshot(); },
    addFiles,
    toggle,
    play,
    pause,
    step,
    subscribe(fn) {
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    },
  };
}
