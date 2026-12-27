# TODO (private notes)

## Tomorrow
- **Artist art from the Spotify Web API.** Show the artist photo (instead of only the album cover) behind the home while music plays.
  - Needs a free Spotify developer app (made by Adam) and a one-time sign-in. Never paste the keys in chat; save them in a local git-ignored file.
  - Look up the artist from the playing track, fetch the artist image, use it as an option next to the album cover backdrop (`np_backdrop`).
  - Fallback: the album cover (already built on branch `feature/album-art-backdrop`), or Deezer's key-free API.
  - Same sign-in also gives phone sync: poll what the Spotify account is playing (any device), so music played on the phone fills the card, with no media buttons at first.
  - Phone playback must open the same full-screen music view and album/artist backdrop as music played on the TV.
  - Own branch + subagent.

## Open
- Check the 30 minute idle power-off (Smart Idle, `tv_off`) worked.
- Verify the Hausmanns bro filter (Monday).
- Retry the 19 nature photos Wikimedia rate-limited (scene-photos/fetch-nature.sh).
- Raspberry Pi + PIR motion sensor to wake the TV, once the hardware arrives.
- Album cover backdrop: build, apply and check with a song playing (branch `feature/album-art-backdrop`).
