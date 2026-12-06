//! Small general-purpose helpers, not tied to Valorant.
pub mod difflib;

/// Round to 2 decimals, half to even (Python's round(v, 2) on the analyser's timestamps).
pub fn round2(v: f64) -> f64 {
    (v * 100.0).round_ties_even() / 100.0
}

/// Round to 3 decimals (confidence values in the JSON results).
pub fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}
