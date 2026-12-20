const fs = require('fs');
const http = require('http');
const path = require('path');

http.get('http://127.0.0.1:39728/json/list', response => {
  let body = '';
  response.on('data', chunk => {
    body += chunk;
  });
  response.on('end', () => {
    const target = JSON.parse(body).find(item => item.type === 'page');
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    socket.onopen = () => {
      const expression = `(() => {
        const describe = element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            selector: element.matches('.tsv-settings')
              ? '.tsv-settings'
              : element.matches('.tsv-settings-categories')
                ? '.tsv-settings-categories'
                : element.matches('.tsv-settings-subcategory')
                  ? '.tsv-settings-subcategory'
                  : element.matches('.tsv-view')
                    ? '.tsv-view'
                    : element.tagName.toLowerCase(),
            tag: element.tagName,
            className: element.className,
            id: element.id,
            text: element.textContent.trim().slice(0, 120),
            rect: [rect.x, rect.y, rect.width, rect.height],
            display: style.display,
            visibility: style.visibility,
            opacity: style.opacity,
            position: style.position,
            zIndex: style.zIndex,
            boxSizing: style.boxSizing,
            padding: style.padding,
            border: style.border,
            margin: style.margin,
            font: style.font,
            lineHeight: style.lineHeight,
            whiteSpace: style.whiteSpace,
            flex: style.flex,
            grid: style.grid,
            gridTemplateColumns: style.gridTemplateColumns,
            gridColumn: style.gridColumn,
            gridRow: style.gridRow,
            alignSelf: style.alignSelf,
            height: style.height,
            minHeight: style.minHeight,
            maxHeight: style.maxHeight,
            width: style.width,
            overflow: style.overflow,
            parent: element.parentElement
              ? {
                  tag: element.parentElement.tagName,
                  id: element.parentElement.id,
                  className: element.parentElement.className
                }
              : null,
            children: [...element.children].map(child => {
              const childRect = child.getBoundingClientRect();
              const childStyle = getComputedStyle(child);
              return {
                tag: child.tagName,
                id: child.id,
                className: child.className,
                hidden: child.hidden,
                rect: [childRect.x, childRect.y, childRect.width, childRect.height],
                display: childStyle.display,
                position: childStyle.position,
                gridColumn: childStyle.gridColumn,
                gridRow: childStyle.gridRow
              };
            })
          };
        };
        const selectors = [
          '.tsv-settings',
          '.tsv-settings-categories',
          '.tsv-settings-subcategory',
          '.tsv-view'
        ];
        const nodes = {};
        for (const selector of selectors) {
          nodes[selector] = [...document.querySelectorAll(selector)]
            .map(describe);
        }
        const visibleViews = nodes['.tsv-view']
          .filter(item => item.display !== 'none' && item.visibility !== 'hidden' &&
            Number(item.opacity) !== 0 && item.rect[2] > 0 && item.rect[3] > 0);
        return {
          viewport: [innerWidth, innerHeight, devicePixelRatio],
          navItems: [...document.querySelectorAll('.tsv-settings-categories *')]
          .map(element => {
            const rect = element.getBoundingClientRect();
            return {
              text: element.textContent.trim(),
              classList: [...element.classList],
              tag: element.tagName,
              href: element.getAttribute('href'),
              dataset: { ...element.dataset },
              rect: [rect.x, rect.y, rect.width, rect.height]
            };
          }).filter(item =>
            item.text &&
            item.rect[2] > 0 &&
            item.rect[3] > 0 &&
            item.rect[3] <= 60
          ),
          nodes,
          visibleViews,
          bodyChildren: [...document.body.children].map(describe),
          appChildren: document.querySelector('#app')
            ? [...document.querySelector('#app').children].map(describe)
            : []
        };
      })()`;
      socket.send(JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true }
      }));
    };
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id !== 1) return;
      const output = message.result.result.value;
      const outputPath = path.join(
        process.env.TEMP,
        'ts6-parity-vm-20261203',
        'native-settings-hierarchy.json',
      );
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
      console.log(JSON.stringify({
        hierarchy: outputPath,
        viewport: output.viewport,
        navItems: output.navItems,
        roots: output.nodes['.tsv-settings'].length,
        categories: output.nodes['.tsv-settings-categories'].length,
        subcategories: output.nodes['.tsv-settings-subcategory'].length,
        visibleViews: output.visibleViews.map(item => ({
          className: item.className,
          rect: item.rect
        }))
      }, null, 2));
      socket.close();
    };
  });
});
