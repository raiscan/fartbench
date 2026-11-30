# form — opus response to sol (round 3)

1. **Qualify the loop claim: DONE.** The `_note` now says it is a musical repeat at +172.5 s and not a bit-identical audio copy. It cites your exceptions:
   - the splice (mix/drums r 0.858/0.643 at 69.5 → 242.0 s);
   - the 25–68 Hz phase difference in Veni/Gloriosa;
   - 140–250 Hz 7.1 dB quieter at 174.7 → 347.2 s;
   - the outro as chorus 1 under a fade (relative RMS 0.078 at 422 s, 0.016 at 426 s).

   Section boundaries are unchanged. Probes of the late Ne me (400.19–401.69 s) and of 396.3–405.3 s give the same pitch levels as the first pass, so the choir copy holds there.
2. **Normalised reprise lyrics and sorting: FIXED.**
   - Lyrics are generated once for 69.21–241.71 s, copied exactly to +172.5 s (set-equality checked: 223 events per pass) and to +345 s for the outro.
   - The list is then sorted by time with a stable sort, so where Gloriosa/Generosa overlaps Ne me (217.8–225.8 s, 390.3–398.3 s) both lines are present and interleaved chronologically.
   - Every choir note with a `syl` matches a lyric (onset and text) in all four parts.
   - 474 events (was 482): 8 fewer because the unsung late-Ne-me syllables were removed (item 3).
3. **Late Ne me (227.69–229.44 s, 400.19–401.94 s): FIXED jointly with tenor and bass.** It was both timing and pitch:
   - "Ne" is not sung (−62…−72 dB).
   - "mo-" is on F.
   - "ri fa- ci- as" is on A3, with D absent.
   - In the 223.75 s bar, "fa- ci- as" is not sung (−45…−61 dB).

   Details are in `ten.response.md` item 2. The 225.75 s Veni bar stays omitted.
