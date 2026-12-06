use analyzer::image::{in_range, Bgr, Gray};

fn bgr(w: usize, h: usize, px: &[[u8; 3]]) -> Bgr {
    Bgr { w, h, data: px.iter().flatten().copied().collect() }
}

fn close(a: &[u8], b: &[u8]) {
    assert_eq!(a.len(), b.len());
    for (i, (x, y)) in a.iter().zip(b).enumerate() {
        assert!((*x as i32 - *y as i32).abs() <= 1, "pixel {i}: {x} vs {y}");
    }
}

#[test]
fn hsv_matches_opencv() {
    let img = bgr(6, 1, &[[255, 255, 255], [0, 0, 255], [40, 200, 30], [200, 180, 20], [90, 90, 90], [30, 60, 250]]);
    let hsv = img.to_hsv();
    let want: Vec<u8> = [[0, 0, 255], [0, 255, 255], [62, 217, 200], [93, 229, 200], [0, 0, 90], [4, 224, 250]]
        .iter().flatten().copied().collect();
    assert_eq!(hsv.data, want);
}

#[test]
fn in_range_is_inclusive() {
    let hsv = bgr(2, 1, &[[10, 60, 185], [10, 61, 185]]);
    assert_eq!(in_range(&hsv, [0, 0, 185], [180, 60, 255]).data, vec![255, 0]);
}

#[test]
fn linear_resize_matches_opencv() {
    let g = Gray { w: 3, h: 2, data: vec![0, 50, 100, 150, 200, 250] };
    close(&g.resize_linear(5, 3).data, &[0, 20, 50, 80, 100, 75, 95, 125, 155, 175, 150, 170, 200, 230, 250]);
    let b = Gray { w: 6, h: 6, data: (0..36).map(|v| (v * 7) as u8).collect() };
    close(&b.resize_linear(4, 3).data, &[23, 33, 44, 54, 107, 117, 128, 138, 191, 201, 212, 222]);
}

#[test]
fn cubic_resize_matches_opencv() {
    let img = bgr(3, 2, &[[0; 3], [50; 3], [100; 3], [150; 3], [200; 3], [250; 3]]);
    let out = img.resize_cubic(6, 4).channel(0);
    close(&out.data, &[0, 0, 18, 51, 75, 89, 29, 44, 67, 101, 124, 139, 111, 126, 149, 183, 206, 221, 161, 175, 199,
                       232, 255, 255]);
}

#[test]
fn area_resize_matches_opencv() {
    let b = Gray { w: 6, h: 6, data: (0..36).map(|v| (v * 7) as u8).collect() };
    close(&b.resize_area(4, 3).data, &[23, 33, 44, 54, 107, 117, 128, 138, 191, 201, 212, 222]);
}

#[test]
fn crop_clamps_like_numpy() {
    let img = Bgr::new(4, 4);
    let c = img.crop(2, 3, 10, 10);
    assert_eq!((c.w, c.h), (2, 1));
}
