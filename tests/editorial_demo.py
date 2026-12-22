from unittest.mock import patch
from urllib.parse import urlsplit

from editorial import SOURCES
from library import Problem
from server import main


def example_feed(source, etag, modified):
    if etag:
        return None
    if source == 'nng':
        raise Problem('模拟网络断开', 502)
    if source == 'figma':
        return b'''<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Layout review</title>
          <link rel="alternate" href="https://www.figma.com/release-notes/?title=layout"/>
          <updated>2026-12-20T08:00:00Z</updated></entry></feed>''', 'demo', ''
    host = urlsplit(SOURCES[source][2]).hostname
    return '''<rss><channel>
      <item><title>Designing a fluid type scale</title><link>https://tympanus.net/codrops/type/</link></item>
      <item><title>Grid animation &amp; motion</title><link>https://tympanus.net/codrops/grid/</link></item>
      <item><title>Grid again</title><link>https://tympanus.net/codrops/grid?utm_source=test</link></item>
    </channel></rss>'''.replace('tympanus.net', host).encode(), 'test', ''


if __name__ == '__main__':
    with patch('editorial.fetch', example_feed):
        main()
