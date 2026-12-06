//! Is Valorant running? Read from the Windows process list (no game memory is ever touched).
pub const GAME_PROCESS: &str = "VALORANT-Win64-Shipping.exe";

/// Whether a process with this exe name is running.
#[cfg(windows)]
pub fn running(exe: &str) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    // SAFETY: a process snapshot walked with a correctly sized entry, then closed.
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return false;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut found = false;
        let mut more = Process32FirstW(snap, &mut entry) != 0;
        while more && !found {
            found = same_name(&entry.szExeFile, exe);
            more = Process32NextW(snap, &mut entry) != 0;
        }
        CloseHandle(snap);
        found
    }
}

#[cfg(not(windows))]
pub fn running(_exe: &str) -> bool {
    false
}

/// A NUL-terminated UTF-16 exe name against `exe`, ignoring case.
pub fn same_name(wide: &[u16], exe: &str) -> bool {
    let len = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
    String::from_utf16_lossy(&wide[..len]).eq_ignore_ascii_case(exe)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain([0, 7, 7]).collect()
    }

    #[test]
    fn matches_exe_names_ignoring_case_and_padding() {
        assert!(same_name(&wide("valorant-win64-shipping.exe"), GAME_PROCESS));
        assert!(!same_name(&wide("VALORANT.exe"), GAME_PROCESS));
    }

    #[test]
    fn finds_this_test_process_and_not_a_made_up_one() {
        let me = std::env::current_exe().unwrap();
        assert!(running(&me.file_name().unwrap().to_string_lossy()));
        assert!(!running("no-such-process-aimcoach.exe"));
    }
}
