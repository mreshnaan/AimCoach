//! Player and agent names as OCR reads them: normalising, fuzzy matching, name checks.
use std::sync::LazyLock;

use regex::Regex;

use crate::util::difflib::ratio;

pub const MIN_NAME: usize = 3; // Riot game names are 3-16 characters
pub const MAX_NAME: usize = 16;
const SAME_NAME: f64 = 0.75; // similarity at which two OCR readings count as the same player
const AGENT_MATCH: f64 = 0.6;

pub const AGENTS: [&str; 29] = ["Astra", "Breach", "Brimstone", "Chamber", "Clove", "Cypher", "Deadlock", "Fade",
    "Gekko", "Harbor", "Iso", "Jett", "KAY/O", "Killjoy", "Miks", "Neon", "Omen", "Phoenix", "Raze", "Reyna", "Sage",
    "Skye", "Sova", "Tejo", "Veto", "Viper", "Vyse", "Waylay", "Yoru"];

static NOISE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)client\s*fps|shooting\s*error|spectators|network|packet|show\s*/?\s*hide|toggle|\[").unwrap()
});
static NON_WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[\W_]").unwrap());

/// Lower case, letters and digits only (any script: names can be 山川菊美 or Ёжик).
pub(crate) fn norm(name: &str) -> String {
    NON_WORD.replace_all(&name.to_lowercase(), "").into_owned()
}

/// OCR often clips or misreads a letter ('Urus', 'Eurs', 'Burus' for 'Eurus').
pub fn same_name(a: &str, b: &str) -> bool {
    let (a, b) = (norm(a), norm(b));
    if a.is_empty() || b.is_empty() {
        return false;
    }
    let long_enough = a.chars().count() >= MIN_NAME && b.chars().count() >= MIN_NAME;
    if long_enough && (a.contains(&b) || b.contains(&a)) {
        return true;
    }
    ratio(&a, &b) >= SAME_NAME
}

/// Could this word be a player name? (3-16 letters, not a number, not HUD noise)
pub fn is_name(w: &str) -> bool {
    let n = norm(w);
    let len = n.chars().count();
    (MIN_NAME..=MAX_NAME).contains(&len) && !n.chars().all(char::is_numeric) && !NOISE.is_match(w)
}

/// Python's str.title(): first letter of each word upper case, the rest lower case.
fn title(text: &str) -> String {
    let mut out = String::new();
    let mut prev_letter = false;
    for c in text.chars() {
        match (c.is_alphabetic(), prev_letter) {
            (true, true) => out.extend(c.to_lowercase()),
            (true, false) => out.extend(c.to_uppercase()),
            _ => out.push(c),
        }
        prev_letter = c.is_alphabetic();
    }
    out
}

/// Snap an OCR'd agent name to the closest known agent ('Cmen' -> 'Omen'); unknown names stay as read,
/// so agents released after this list still show up.
pub fn agent_name(text: &str) -> String {
    let n = norm(text);
    let mut best = (AGENTS[0], -1.0);
    for a in AGENTS {
        let r = ratio(&norm(a), &n);
        if r > best.1 {
            best = (a, r); // the first best wins, like Python's max()
        }
    }
    if best.1 >= AGENT_MATCH { best.0.to_string() } else { title(text) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_name_tolerates_ocr_slips() {
        for m in ["Urus", "Eurs", "Burus", "eurus"] {
            assert!(same_name("Eurus", m), "{m}");
        }
        assert!(!same_name("Eurus", "SanZzz"));
        assert!(same_name("Ёжик", "ёжик"));
    }

    #[test]
    fn names_and_noise() {
        assert!(is_name("山川菊美"));
        assert!(!is_name("ClientFPS"));
        assert!(!is_name("1234"));
        assert!(!is_name("-1-"));
    }

    #[test]
    fn agent_name_snaps_ocr_slips() {
        assert_eq!(agent_name("Cmen"), "Omen");
        assert_eq!(agent_name("BRIMSTONE"), "Brimstone");
        assert_eq!(agent_name("KAYO"), "KAY/O");
        assert_eq!(agent_name("Zzyzx"), "Zzyzx");
        assert_eq!(agent_name("zzyzx abc"), "Zzyzx Abc");
    }
}
