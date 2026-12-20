const http = require('http');

function getTarget() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:39728/json/list', response => {
      let body = '';
      response.on('data', chunk => {
        body += chunk;
      });
      response.on('end', () => resolve(JSON.parse(body).find(item => item.type === 'page')));
    }).on('error', reject);
  });
}

async function main() {
  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  let nextId = 1;
  const pending = new Map();
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    entry.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise(resolve => {
    const id = nextId++;
    pending.set(id, { resolve });
    socket.send(JSON.stringify({ id, method, params }));
  });

  const clickPrivacy = await send('Runtime.evaluate', {
    expression: `(() => {
      const label = [...document.querySelectorAll('.tsv-text-truncate')]
        .find(element => element.textContent.trim() === '隐私');
      if (!label) return { clicked: false };
      const target = label.closest('.tsv-item-content')?.parentElement || label.closest('.tsv-item-content');
      target?.click();
      return { clicked: Boolean(target), className: target?.className };
    })()`,
    returnByValue: true
  });
  await new Promise(resolve => setTimeout(resolve, 500));
  const clickManage = await send('Runtime.evaluate', {
    expression: `(() => {
      const label = [...document.querySelectorAll('*')]
        .find(element => element.childElementCount === 0 &&
          element.textContent.trim() === '管理受信任网站');
      const target = label?.closest('.ts-external-links-manage-entry') ||
        label?.closest('.tsv-item-content') ||
        label?.closest('[role="button"]');
      target?.click();
      return {
        clicked: Boolean(target),
        tag: target?.tagName,
        className: target?.className
      };
    })()`,
    returnByValue: true
  });
  await new Promise(resolve => setTimeout(resolve, 500));
  const clickAppearance = await send('Runtime.evaluate', {
    expression: `(() => {
      const label = [...document.querySelectorAll('.tsv-text-truncate')]
        .find(element => element.textContent.trim() === '外观');
      const target = label?.closest('.tsv-item-content')?.parentElement ||
        label?.closest('.tsv-item-content');
      target?.click();
      return { clicked: Boolean(target), className: target?.className };
    })()`,
    returnByValue: true
  });
  await new Promise(resolve => setTimeout(resolve, 500));
  const inspect = await send('Runtime.evaluate', {
    expression: `(() => {
      const describe = element => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: element.className,
          text: element.textContent.trim().slice(0, 300),
          rect: [rect.x, rect.y, rect.width, rect.height]
        };
      };
      return {
        rootElementKeys: Object.keys(document.querySelector('.ts-privacy-trusted-hosts') || {})
          .filter(key => /vue|__|workflow/i.test(key)),
        rootStoreKeys: (() => {
          const root = document.querySelector('.ts-privacy-trusted-hosts')?.__vue__?.$root;
          const state = root?.$store?.state;
          return state ? Object.keys(state).filter(key => /workflow|trusted|settings|appearance/i.test(key)) : [];
        })(),
        workflowComponents: (() => {
          const root = document.querySelector('.ts-privacy-trusted-hosts')?.__vue__?.$root;
          if (!root) return [];
          const found = [];
          const queue = [root];
          const seen = new Set();
          while (queue.length && found.length < 40) {
            const component = queue.shift();
            if (!component || seen.has(component)) continue;
            seen.add(component);
            const dataKeys = component._data ? Object.keys(component._data) : [];
            const relevant = dataKeys.filter(key => /workflow|trusted|settings|appearance/i.test(key));
            if (relevant.length > 0) {
              found.push({
                name: component.$options?.name || component.$options?._componentTag || null,
                dataKeys: relevant,
                props: Object.keys(component.$props || {}).filter(key => /workflow|trusted|settings|appearance/i.test(key))
              });
            }
            queue.push(...(component.$children || []));
          }
          return found;
        })(),
        matchingStorage: Object.fromEntries(
          Object.keys(localStorage)
            .filter(key => /trusted|workflow|confirmation/i.test(key))
            .map(key => [key, localStorage.getItem(key)?.slice(0, 2000)])
        ),
        locationTitle: [...document.querySelectorAll('.tsv-navigation-bar, .ts-navigation-bar, .title')]
          .map(describe).filter(item => item.rect[2] > 0).slice(0, 30),
        headings: [...document.querySelectorAll('.ts-widget-section-header .title')]
          .map(describe).filter(item => item.rect[2] > 0),
        manage: [...document.querySelectorAll('*')]
          .filter(element => element.childElementCount === 0 &&
            element.textContent.trim() === '管理受信任网站')
          .map(describe),
        trustedHostRoot: document.querySelector('.ts-privacy-trusted-hosts')?.outerHTML || null,
        appearance: (() => {
          const describeElement = element => {
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              tag: element.tagName,
              className: element.className,
              rect: [rect.x, rect.y, rect.width, rect.height],
              display: style.display,
              padding: style.padding,
              border: style.border,
              borderRadius: style.borderRadius,
              background: style.backgroundColor,
              color: style.color,
              font: style.font,
              lineHeight: style.lineHeight,
              opacity: style.opacity,
              transform: style.transform
            };
          };
          const toggle = document.querySelector(
            '.ts-appearance-settings input[type="checkbox"], ' +
            '.ts-appearance-settings [role="switch"]'
          );
          return {
            rootMetrics: {
              documentZoom: getComputedStyle(document.documentElement).zoom,
              bodyZoom: getComputedStyle(document.body).zoom,
              bodyFont: getComputedStyle(document.body).font,
              rootFontSize: getComputedStyle(document.documentElement).fontSize
            },
            picker: describeElement(
              document.querySelector('.ts-appearance-settings .tsv-settings-theme-picker')
            ),
            themeItems: [...document.querySelectorAll(
              '.ts-appearance-settings .tsv-settings-theme-picker-item'
            )].map(element => ({
              ...describeElement(element),
              offset: [element.offsetWidth, element.offsetHeight],
              scroll: [element.scrollWidth, element.scrollHeight],
              client: [element.clientWidth, element.clientHeight],
              lineBox: (() => {
                const range = document.createRange();
                range.selectNodeContents(element);
                const rect = range.getBoundingClientRect();
                return [rect.x, rect.y, rect.width, rect.height];
              })()
            })),
            toggle: describeElement(toggle),
            toggleRoot: toggle?.closest('.ts-toggle, [role="switch"], label')?.outerHTML || null,
            userStyleButton: describeElement(
              document.querySelector('.ts-appearance-settings [data-theme-directory]')
            )
          };
        })(),
        visibleRows: [...document.querySelectorAll('.tsv-item-content, [role="button"], button')]
          .map(describe).filter(item => item.rect[2] > 0 && item.rect[3] > 0).slice(0, 50),
        html: document.querySelector('.tsv-settings-subcategory')?.innerHTML.slice(0, 4000)
      };
    })()`,
    returnByValue: true
  });
  console.log(JSON.stringify({
    clickPrivacy: clickPrivacy.result.value,
    clickManage: clickManage.result.value,
    clickAppearance: clickAppearance.result.value,
    inspect: inspect.result.value
  }, null, 2));
  socket.close();
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
