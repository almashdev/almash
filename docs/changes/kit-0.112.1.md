# Kit 0.112.1: the edge of a visitor group shows on an iPhone (REQ-120)

- The circle that stands for several visitors on the phone map had a black edge on an iPhone, so in dark it could not be seen. Its edge is red again when one of them is hot, blue when one is on the site now, and grey otherwise.
- Cause: the map library reads the short form of a group sum (`['+', x]`) as the word "+" on an iPhone. The sum is now written in full, and an edge without a number falls back to grey.
- A brand only takes the tag and makes a new app build.
