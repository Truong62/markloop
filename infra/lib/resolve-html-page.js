async function handler(event) {
  var request = event.request;
  var path = request.uri.replace(/\/+$/, '');
  if (path === '') {
    request.uri = '/index.html';
  } else if (!path.includes('.')) {
    request.uri = path + '.html';
  }
  return request;
}
