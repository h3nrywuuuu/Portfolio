let metadata={};
export function setMediaMetadata(value){metadata=value&&typeof value==='object'?value:{}}
export function imageAttrs(src,{hero=false,zoom=1}={}){const info=metadata[src],size=info&&Number.isFinite(info.width)&&Number.isFinite(info.height)&&info.width>0&&info.height>0?` width="${info.width}" height="${info.height}"`:'';const sources=info?.srcset?.filter(v=>/^\.\/assets\/[a-zA-Z0-9_./-]+$/.test(v.src)&&Number.isFinite(v.width)&&v.width>0);const scale=Number.isFinite(zoom)?Math.min(3,Math.max(1,zoom)):1;const responsive=sources?.length?` srcset="${sources.map(v=>v.src+' '+v.width+'w').join(', ')}" sizes="${hero?'100vw':`(max-width: 650px) ${100*scale}vw, ${50*scale}vw`}"`:'';return `${size}${responsive} decoding="async" loading="${hero?'eager':'lazy'}"${hero?' fetchpriority="high"':''}`}

const posters = new Map();
let observer;

function capturePoster(src) {
  return new Promise(resolve => {
    const probe = document.createElement('video');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const timer = setTimeout(() => finish(null), 15000);
    function finish(poster) {
      clearTimeout(timer);
      probe.onloadedmetadata = probe.onseeked = probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      resolve(poster);
    }

    // Seek on a separate element so playback always starts at zero.
    probe.muted = true;
    probe.playsInline = true;
    probe.crossOrigin = 'anonymous';
    probe.preload = 'metadata';
    probe.onerror = () => finish(null);
    const times = [];
    probe.onloadedmetadata = () => {
      const {duration, videoWidth, videoHeight} = probe;
      if (!Number.isFinite(duration) || duration <= 0 || !videoWidth || !videoHeight) return finish(null);
      const scale = Math.min(1, 1600 / videoWidth, 1200 / videoHeight);
      canvas.width = Math.round(videoWidth * scale);
      canvas.height = Math.round(videoHeight * scale);
      times.push(duration * .25, duration * .5);
      probe.currentTime = Math.min(1, duration * .1);
    };
    probe.onseeked = () => {
      try {
        // Skip nearly black intros using a small sample.
        if (times.length) {
          ctx.drawImage(probe, 0, 0, 32, 18);
          const pixels = ctx.getImageData(0, 0, 32, 18).data;
          let bright = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] + pixels[i+1] + pixels[i+2] > 90) bright++;
          }
          if (bright < 32) {
            probe.currentTime = times.shift();
            return;
          }
        }
        ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', .88));
      } catch {
        finish(null);
      }
    };
    probe.src = src;
  });
}

async function preview(video) {
  if (!video.paused || video.currentTime || video.poster) return;
  const src = video.src;
  if (!posters.has(src)) {
    if (posters.size >= 24) posters.delete(posters.keys().next().value);
    posters.set(src, capturePoster(src));
  }
  const pending = posters.get(src);
  const poster = await pending;
  if (!poster && posters.get(src) === pending) posters.delete(src);
  if (!video.isConnected || video.src !== src || !video.paused || video.currentTime || video.poster) return;
  if (poster) video.poster = poster;
  else video.preload = 'metadata';
}

export function bindVideoPreviews() {
  observer?.disconnect();
  const videos = document.querySelectorAll('.block video[src]');
  if (!videos.length) return;
  if (!window.IntersectionObserver) return videos.forEach(preview);
  observer ??= new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      preview(target);
    }
  }, {rootMargin: '300px'});
  videos.forEach(video => observer.observe(video));
}
