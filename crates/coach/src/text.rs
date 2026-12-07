//! Number formatting shared by the coach's messages, matching the browser app's output.
use crate::score::js_round;

/// 0.55 -> "55%".
pub fn pct(x: f64) -> String {
    format!("{}%", js_round(x * 100.0))
}

/// 610.4 -> "610 ms".
pub fn msec(x: f64) -> String {
    format!("{} ms", js_round(x))
}

/// A number as JavaScript prints it: 16 -> "16", 0.96 -> "0.96".
pub fn num(x: f64) -> String {
    format!("{x}")
}

/// 78540 -> "78,540" (en-US toLocaleString).
pub fn thousands(n: u64) -> String {
    let digits = n.to_string();
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_like_the_browser_app() {
        assert_eq!((pct(0.555), msec(610.4), num(16.0), num(0.96)), ("56%".into(), "610 ms".into(), "16".into(), "0.96".into()));
        assert_eq!((thousands(0), thousands(999), thousands(78540), thousands(1234567)),
                   ("0".into(), "999".into(), "78,540".into(), "1,234,567".into()));
    }
}
