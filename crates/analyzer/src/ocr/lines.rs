//! Group OCR words into text lines.
use super::OcrItem;

/// Group OCR items into text lines (top to bottom), each line left to right. An item joins the current
/// line when its centre is within `tolerance` px of the line's first item.
pub fn lines(items: &[OcrItem], tolerance: f64) -> Vec<Vec<OcrItem>> {
    let mut sorted = items.to_vec();
    sorted.sort_by(|a, b| a.y.total_cmp(&b.y));
    let mut rows: Vec<Vec<OcrItem>> = vec![];
    for item in sorted {
        match rows.last_mut() {
            Some(row) if (row[0].y - item.y).abs() <= tolerance => row.push(item),
            _ => rows.push(vec![item]),
        }
    }
    for row in &mut rows {
        row.sort_by(|a, b| a.x.total_cmp(&b.x));
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(t: &str, x: f64, y: f64) -> OcrItem {
        OcrItem { text: t.into(), x, y, conf: 1.0 }
    }

    #[test]
    fn groups_rows_and_orders_words() {
        let items = [w("victim", 200.0, 12.0), w("second", 10.0, 40.0), w("killer", 10.0, 10.0)];
        let rows: Vec<Vec<String>> = lines(&items, 8.0).iter().map(|r| r.iter().map(|i| i.text.clone()).collect()).collect();
        assert_eq!(rows, vec![vec!["killer", "victim"], vec!["second"]]);
    }
}
