'use strict';

function recoveryDocument(html, attempt) {
  if (typeof attempt !== 'string' || !/^[0-9]{13}$/.test(attempt)) return html;
  // A distinct path also changes the URLs of relative ES module imports.
  return html.replace(/\b(?:src|href)="([^"]+)"/g, (attribute, url) => {
    const [path, query] = url.split('?');
    if (/^\/(?:src\/|quiz-mode\/js\/)/.test(path)) {
      return attribute.replace(url, '/boot-recovery/' + attempt + url);
    }
    if (/^\/(?:shared\/|socket\.io\/socket\.io\.js$|quiz-mode\/css\/)/.test(path)) {
      return attribute.replace(url, path + (query ? '?' + query + '&' : '?') + 'retry=' + attempt);
    }
    return attribute;
  });
}

module.exports = { recoveryDocument };
