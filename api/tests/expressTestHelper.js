const express = require("express");

function invokeExpress(router, mountPath, { method = "GET", url = "/", body = undefined } = {}) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);

  return new Promise((resolve, reject) => {
    const [pathname, search] = url.split("?");
    const queryObj = Object.fromEntries(new URLSearchParams(search || "").entries());

    const headers = {};
    if (body !== undefined) {
      headers["content-type"] = "application/json";
    }

    const req = {
      method: method.toUpperCase(),
      url,
      originalUrl: url,
      path: pathname,
      query: queryObj,
      headers,
      body: body !== undefined ? body : {},
      ip: "127.0.0.1",
      connection: { remoteAddress: "127.0.0.1" },
      socket: { remoteAddress: "127.0.0.1" },
      get(name) {
        return headers[String(name).toLowerCase()];
      },
      header(name) {
        return headers[String(name).toLowerCase()];
      },
      // express.json() skips parsing when req._body is true
      _body: true,
    };

    const resHeaders = {};
    let statusCode = 200;
    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      status(code) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      setHeader(k, v) {
        resHeaders[String(k).toLowerCase()] = v;
      },
      getHeader(k) {
        return resHeaders[String(k).toLowerCase()];
      },
      set(k, v) {
        this.setHeader(k, v);
        return this;
      },
      json(payload) {
        this.headersSent = true;
        resolve({ status: statusCode, headers: resHeaders, body: payload });
        return this;
      },
      send(payload) {
        this.headersSent = true;
        resolve({ status: statusCode, headers: resHeaders, body: payload });
        return this;
      },
      end(payload) {
        if (!this.headersSent) {
          this.headersSent = true;
          resolve({ status: statusCode, headers: resHeaders, body: payload });
        }
        return this;
      },
    };

    app.handle(req, res, (err) => {
      if (err) return reject(err);
      if (!res.headersSent) {
        resolve({ status: 404, headers: resHeaders, body: { error: "Not found" } });
      }
    });
  });
}

module.exports = { invokeExpress };
