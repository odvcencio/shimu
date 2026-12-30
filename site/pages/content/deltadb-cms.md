# Data and posts

An app from a template keeps its data in memory, which is enough to start. When data must survive a restart, use [DeltaDB](https://github.com/odvcencio/deltadb), a database server that is also written in Kuda.

See the [posts API](/docs/api/web/cms) and [cache API](/docs/api/web/cache) for package details.

## Connect an app

DeltaDB listens on two addresses: one for keys and values (RESP, the protocol of Redis) and one for SQL (the protocol of PostgreSQL). Start it, then tell the app where it is.

```sh
deltadbd --resp 127.0.0.1:16379 --pg 127.0.0.1:15432 --data ./data
```

```sh
export DELTADB_RESP_ADDR=127.0.0.1:16379
shimu dev
```

Notes and items now survive a restart. Journals with posts also read `DELTADB_PG_ADDR`. If the server needs a password, set `DELTADB_PASSWORD`.

**Neither protocol is encrypted.** Keep the database on the same machine or on a private network that you trust.

## Read and write a key

The client comes as a package. Each call opens its own connection and gives up after 3 seconds. Keys have up to 64 bytes, and values up to 256.

```kuda
import "github.com/odvcencio/deltadb/client" as deltadb

// Returns the size of the note, or none if the store did not answer.
func LoadNote(store: &deltadb.Config, mut out: []mut u8) -> ?usize uses /net:rw, /clock:ro {
    let note = store.Get(b"note:orion", out)
    if note.err == 0 {
        return some(note.val)
    }
    match note {
        deltadb.ClientErr.Nil => {
            return some(0)
        },
        _ => {},
    }
    return none
}
```

`Get` fails with `Nil` when the key does not exist. Compare errors by name, as here: their numbers are not fixed.

| Error | Meaning |
| --- | --- |
| `Disabled` | The address is empty, so no database is set up |
| `Nil` | The key does not exist |
| `NoAuth`, `WrongPassword` | The server wants a password, or another one |
| `Timeout`, `Closed` | No answer in time, or the server ended the connection |
| `ShortOutput` | Your buffer is too small for the reply |
| `BadAddress`, `BadArgument` | An address, key, value or expiry is not valid |
| `Duplicate`, `BadSQL` | The row exists already, or the statement is wrong |
| `Refused`, `Malformed` | Another error reply, or a reply that does not follow the protocol |

The other calls for keys are `Set`, `SetEx` with an expiry in seconds, `Del`, `Incr`, `Expire`, `TTL`, `Ping` and `Auth`.

## Run SQL

`Exec` returns the number of rows it changed. `Query` writes the rows into your buffer, and `PgIterRows` steps through them.

```kuda
import "github.com/odvcencio/deltadb/client" as deltadb

// Returns the length of the longest title. rows holds the reply.
func LongestTitle(db: &deltadb.Config, mut rows: []mut u8) -> usize uses /net:rw, /clock:ro {
    let used = db.Query(b"SELECT slug, title FROM posts", rows)
    guard used.err == 0 else {
        return 0
    }
    var row: deltadb.PgRow
    var at: usize = 0
    var longest: usize = 0
    while deltadb.PgIterRows(rows[0..used.val], at, &mut row) {
        let title = rows[row.start[1]..row.end[1]]
        if title.len > longest {
            longest = title.len
        }
        at = row.next
    }
    return longest
}
```

`row.start` and `row.end` have the place of each column in `rows`, up to 32 columns. `row.isNull[1]` tells an SQL `NULL` from an empty text. If one row does not fit in 32 KiB, `QueryScratch` takes a larger working buffer from you.

When you put a value into a statement, pass it through `WriteSQLEsc`, which removes NUL bytes and doubles single quotes.

## Publish posts

`shimu.web.cms` stores short posts: 64 bytes for the slug, 64 for the title and 384 for the body.

```kuda
import shimu.web.cms

func Publish(blog: &cms.Config) -> bool uses /net:rw, /clock:ro {
    guard blog.EnsureSchema().err == 0 else {
        return false
    }
    return blog.UpsertPost(b"first-light", b"First light", b"The telescope works.").err == 0
}
```

- `EnsureSchema` creates the table `posts` when it is missing. Set `tablePrefix` to keep several apps apart.
- `UpsertPost` changes the post with this slug or adds it.
- `GetPostBySlug` returns `false` when there is no such post.
- `ListPosts` returns up to 32 posts, sorted by slug.
- `DeletePost` returns the number of posts it removed.

These calls fail with a number: 107 means that no address is set, 22 that an argument is not valid, 71 that the database failed, and 11 that `UpsertPost` gave up after three tries.

## Cache what you read

A `query.Resource` ties a key to two times: how long a value is fresh, and how long an old value may still be shown. Nightwatch uses 5 and 30 seconds, so a short outage of the database does not empty the page.

```kuda
import (
    "github.com/odvcencio/deltadb/client" as deltadb
    shimu.web.query
    shimu.web.store
)

func SaveNote(db: &deltadb.Config, cache: &mut query.Cache, note: []u8) -> bool uses /net:rw, /clock:ro {
    return store.Save(db, cache, b"note:orion", note).err == 0
}
```

`store.Save` forgets the cached value only after the database has accepted the new one. To show a change before that, call `Optimistic` on the resource. When the save is done, call `Resolve` on the cache. It puts the old value back if the save failed.
