//! Everything the coach looks at besides the saved state, gathered from the store once per request: all analysed
//! videos (Outplayed clips and the app's own recordings) as one report, and the synced Riot matches with their
//! hit spread.
use coach::diagnose::{Evidence, Hits};
use coach::video::VideoReport;
use store::{RiotMatch, Store};

use crate::commands::videos::all_videos;

/// Riot matches the coach looks at.
const RECENT_MATCHES: usize = 20;

pub struct Gathered {
    pub videos: Option<VideoReport>,
    /// Newest first.
    pub recent: Vec<RiotMatch>,
}

impl Gathered {
    pub fn load(store: &Store) -> anyhow::Result<Gathered> {
        Ok(Gathered { videos: all_videos(store)?, recent: store.riot_matches().list(RECENT_MATCHES)? })
    }

    pub fn evidence(&self) -> Evidence<'_> {
        Evidence { videos: self.videos.as_ref(), hits: hits(&self.recent) }
    }
}

/// Head, body and leg hits summed over the matches (None without matches).
fn hits(matches: &[RiotMatch]) -> Option<Hits> {
    (!matches.is_empty()).then(|| matches.iter().fold(Hits { matches: matches.len(), ..Hits::default() }, |h, m| Hits {
        head: h.head + m.headshots, body: h.body + m.bodyshots, legs: h.legs + m.legshots, ..h
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sums_the_hit_spread() {
        let m = |head, body, legs| RiotMatch { headshots: head, bodyshots: body, legshots: legs, ..RiotMatch::default() };
        assert_eq!(hits(&[m(1, 2, 3), m(4, 5, 6)]), Some(Hits { matches: 2, head: 5, body: 7, legs: 9 }));
        assert_eq!(hits(&[]), None);
    }
}
