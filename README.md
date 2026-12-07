<p align="center">
  <a href="http://runnerty.io">
    <img height="257" src="https://runnerty.io/assets/header/logo-stroked.png">
  </a>
  <p align="center">Smart Processes Management</p>
</p>

[![NPM version][npm-image]][npm-url] [![Downloads][downloads-image]][npm-url]
<a href="#badge">
<img alt="code style: prettier" src="https://img.shields.io/badge/code_style-prettier-ff69b4.svg">
</a>

# Server Trigger for [Runnerty]

### Configuration sample:

Add in [config.json]:
This is a special trigger, since by default runnerty imports it to prevent the use of servers from forcing us to import it (as a npm dependency) in our project. It can also be replaced by a custom tigger server, indicating the "type" of this, which allows us to implement our own logic of "on_request".

```json
{
  "general": {
    "servers": [
      {
        "id": "my_srv_sample",
        "port": 8080,
        "endpoint": "/my_endpoint"
      }
    ]
  },
  "triggers": [
    {
      "id": "server_default",
      "type": "@runnerty-trigger-server"
    }
  ]
}
```

#### You can use two different authentication strategies, basic auth or API Key.

Basic Auth (standard):

```json
{
  "general": {
    "servers": [
      {
        "id": "my_srv_sample",
        "port": 8080,
        "endpoint": "/my_endpoint",
        "users": [
          { "user": "user_one", "password": "pass_one" },
          { "user": "user_two", "password": "pass_two" }
        ]
      }
    ]
  }
}
```

API Key. You can send your API-Key in the endpoint call using the `api_key` query parameter or the `x-api-key` header.

```json
{
  "general": {
    "servers": [
      {
        "id": "my_srv_sample",
        "port": 8080,
        "endpoint": "/my_endpoint",
        "apikey": "_API_KEY_SAMPLE_"
      }
    ]
  }
}
```

### Plan sample:

Add in [plan.json]:

```json
{
  "id": "...",
  "name": "...",
  "triggers": [
    {
      "id": "server_default",
      "server": {
        "id": "my_srv_sample",
        "path": "/test",
        "method": "post"
      }
    }
  ]
}
```

#### Usage

Both the values that arrive by `query` and those that arrive in `body` will be available in the chain (via customValues).
So if for example we make a "post" like this:

```
curl -X POST -H "Content-Type: application/json" -d '{"MY_VALUE_ONE":"ONE","MY_VALUE_TWO":"2"}' http://localhost:8080/my_endpoint/test
```

We can make use of the values through the "get values" function:

```
 @GV(MY_VALUE_ONE) / @GV(MY_VALUE_TWO) / @GV(my_query_value)
```

The body is a JSON object (`Content-Type: application/json`) or a form (`application/x-www-form-urlencoded`); a value of the query replaces the one of the body with the same name. The body can be as large as the `limit_req` of the server (`"1mb"`; 100 kB without it): a larger one is answered with 413, and a body that is not JSON with 400. A JSON body that is not an object (a list, `[1, 2]`) is answered with 400 too, `{ "error": "..." }`, and the chain is not started: the custom values are an object.

Values whose name is one of the values of Runnerty (`CHAIN_ID`, `PROCESS_...`) or of a global value of the config are not taken: they cannot replace those values (Runnerty leaves them out, and logs it).

#### The response

The request is answered once the chain is queued: `200`, with an empty body. A `200` says that the chain was queued, not that it ran or ended well. When the chain is not started, the answer says why, as `{ "error": "..." }`, and the sender can tell it from a `200`:

- `409`: a calendar of the trigger (`calendars`) excludes the date, or the chain is not queued (it is already running and does not start again, `ignore_on_concurrence`, or Runnerty is stopping).
- `500`: the calendars cannot be checked, or the chain cannot be queued.
- `503`: with the durable scheduler of Runnerty 4 (`general.scheduler`), the execution cannot be registered (a full disk, a registry that cannot be written): nothing starts, and the sender can send it again.

#### The route

`server.id` is the id of a server of the config (`general.servers`), `server.path` the path after its `endpoint` (`/` without it) and `server.method` the HTTP method (`get`, `post`, `put`...) or `all`. A trigger whose method is not one is not started, with an error that names its chain; and two chains on the same method and path of a server are refused: the second one is not started, with an error that names both.

The path follows the syntax of Express 5 (Runnerty 4), which changed from that of Express 4 (Runnerty 3):

| Runnerty 3 (Express 4) | Runnerty 4 (Express 5)                                     |
| ---------------------- | ---------------------------------------------------------- |
| `/files/*`             | `/files/*path` (or `/files{/*path}` to match `/files` too) |
| `/items/:id?`          | `/items{/:id}`                                             |
| `/items/:id(\d+)`      | `/items/:id` (any value of that part)                      |

`runnerty validate` reports a path that is not valid, and Runnerty does not start with one: the error names the chain and says how to write it. The query is read as in Runnerty 3: `?a[b]=1` is the value `a` with `{ "b": "1" }`, and a repeated name is a list. The `api_key` of the query is not a value of the chain.

Examples of `api-key` authentication:

```
curl -X POST -H "Content-Type: application/json" -H "x-api-key: _API_KEY_SAMPLE_" http://localhost:8080/my_endpoint/test
```

```
curl -X POST -H 'Content-Type: application/json' 'localhost:8080/my_endpoint/test?api_key=_API_KEY_SAMPLE_'
```

[runnerty]: http://www.runnerty.io
[downloads-image]: https://img.shields.io/npm/dm/@runnerty/trigger-server.svg
[npm-url]: https://www.npmjs.com/package/@runnerty/trigger-server
[npm-image]: https://img.shields.io/npm/v/@runnerty/trigger-server.svg
[config.json]: http://docs.runnerty.io/config/
[plan.json]: http://docs.runnerty.io/plan/
