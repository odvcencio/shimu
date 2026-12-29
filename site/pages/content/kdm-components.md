# Templates and components

Pages in a Shimu app are HTML files with a few additions. The `shimu` command turns them into Kuda when you build, so a page is checked like the rest of your code and nothing parses templates while the server runs.

## Share a layout

A `layout.html` wraps every page in its folder and below. `<Slot />` marks where the page goes. The outer layout also has `<Styles />`, which becomes the link to the stylesheet.

```html
<!doctype html>
<html lang="en">
<head>
  <title>Nightwatch</title>
  <Styles />
</head>
<body>
  <main><Slot /></main>
</body>
</html>
```

Put CSS next to the HTML, in `layout.css` or `page.css`. Shimu joins the sheets of the layouts and the page, and gives the file a name that changes with its content. Pages with the same CSS share one file.

## Show a value

Write the name of a field in double braces, in text or inside a quoted attribute.

```html
<h1>{{name}}</h1>
<input type="hidden" name="slug" value="{{slug}}">
```

Each name is a field of `Data` in `pages/data.kd`. The value is escaped for HTML, so a visitor's text cannot become markup. Escaping does not make a value safe as a URL, a style or a script. Check URLs in your loader, and keep values out of `<style>` and `<script>`.

## Reuse a fragment

`{{>observation}}` inserts `app/ui/observation.html`, and the fragment reads the same `Data`. A fragment cannot insert another one. Shimu has two fragments to start from:

```sh
shimu ui add notice
shimu ui diff notice
```

The first command copies the fragment into your app. After that it is your file, and `diff` shows how it differs from the original. The other fragment is `observation`, the form in Nightwatch.

## Write HTML from Kuda

When the markup depends on your code, use `html.Writer`. `Markup` copies what you wrote, and `Value` escapes it. If the buffer is too small, `Finish` returns a number larger than the buffer.

```kuda
import shimu.web.html

func Badge(mut out: []mut u8, label: []u8) -> usize {
    var part: html.Writer
    part.Markup(out, b"<strong class=\"badge\">")
    part.Value(out, label)
    part.Markup(out, b"</strong>")
    return part.Finish()
}
```

## Read older Kuda Markup

This site is built with an older kind of template, Kuda Markup. A `.kdm` file holds components, and each one becomes a function named `Render` plus its name.

```html
package pages

component Hero(title: str) {
  <div class="hero">
    <h1>{title}</h1>
    <a href="/docs">Read the docs</a>
  </div>
}
```

**The native Kuda compiler does not build `.kdm` files.** They need the Go-based compiler, its retired predecessor. The same is true for `@mdpp_file`, which turned the Markdown of these chapters into HTML. Use HTML pages for new work, and keep these rules in mind when you read the source of this site:

- Write a plain `&` in text. It is escaped for you, so `&amp;` would show up as `&amp;amp;`.
- Give each request a buffer of its own. A buffer that requests share can mix two pages.
- Use `component` inside a page. `@stream component` ends the response when it is done.

`shimu.web.highlight` and `shimu.web.mdpp` color code and render Markdown while the server runs. They start the Go-based compiler as a program. Without it, both return the text escaped and unstyled.
