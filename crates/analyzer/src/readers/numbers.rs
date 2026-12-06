//! Numbers on the HUD: the magazine count and the Shooting Error degrees.
use std::sync::LazyLock;

use regex::Regex;

/// Running shots reach ~11 degrees; anything far above that is a misread digit run.
pub const MAX_DEGREES: f64 = 25.0;
const MAX_MAGAZINE: i64 = 100; // the Odin holds the most rounds

static NUMBER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\d+").unwrap());
static DEGREES: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+[.,]\d{1,2})").unwrap());
static O_AS_ZERO: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[oO]([.,]\d)").unwrap());

/// '28' -> 28; unreadable or over 100 -> None.
pub fn magazine(text: &str) -> Option<i64> {
    let v: i64 = NUMBER.find(text)?.as_str().parse().ok()?;
    (v <= MAX_MAGAZINE).then_some(v)
}

/// '0.28°' -> 0.28; unreadable or impossible (over MAX_DEGREES) -> None. OCR reads 0 as o/O.
pub fn degrees(text: &str) -> Option<f64> {
    let text = O_AS_ZERO.replace_all(&text.replace(' ', ""), "0$1").into_owned();
    let v: f64 = DEGREES.captures(&text)?[1].replace(',', ".").parse().ok()?;
    (v <= MAX_DEGREES).then_some(v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn magazine_counts() {
        assert_eq!(magazine("28"), Some(28));
        assert_eq!(magazine("|30"), Some(30));
        assert_eq!(magazine(""), None);
        assert_eq!(magazine("180"), None);
    }

    #[test]
    fn degrees_read_with_ocr_slips() {
        assert_eq!(degrees("0.28°"), Some(0.28));
        assert_eq!(degrees("To.28%"), Some(0.28));
        assert_eq!(degrees("1,5"), Some(1.5));
        assert_eq!(degrees("garbage"), None);
    }

    #[test]
    fn degrees_rejects_impossible_errors() {
        assert_eq!(degrees("80.85°"), None);
        assert_eq!(degrees("11.20°"), Some(11.2));
    }
}
