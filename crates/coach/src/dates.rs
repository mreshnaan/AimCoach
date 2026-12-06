//! Day keys and weekdays, in local dates (never UTC), like the browser app's util.js.
use chrono::{Datelike, Days, NaiveDate};

/// "YYYY-MM-DD".
pub fn day_key(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

pub fn parse_day(s: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").ok()
}

/// Monday = 0 ... Sunday = 6.
pub fn weekday(d: NaiveDate) -> u32 {
    d.weekday().num_days_from_monday()
}

/// `d` moved by `n` days (negative = back).
pub fn add_days(d: NaiveDate, n: i64) -> NaiveDate {
    if n >= 0 { d + Days::new(n as u64) } else { d - Days::new(n.unsigned_abs()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_and_weekdays() {
        let d = NaiveDate::from_ymd_opt(2026, 12, 7).unwrap(); // a Monday
        assert_eq!(day_key(d), "2026-12-07");
        assert_eq!(parse_day("2026-12-07"), Some(d));
        assert_eq!(weekday(d), 0);
        assert_eq!(weekday(add_days(d, 6)), 6);
        assert_eq!(day_key(add_days(d, -7)), "2026-11-30");
    }
}
