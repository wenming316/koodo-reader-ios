#!/usr/bin/env python3
"""
verify_ipa.py — 本地二次验收未签名 IPA（沉淀验收工具）。
检查：ZIP CRC 完整、Payload/*.app 存在、可执行文件 arm64 Mach-O、
      Info.plist 的 Bundle ID / 版本 / MinimumOSVersion / 大小合理。

用法：
  python3 scripts/verify_ipa.py <ipa路径> [期望MinimumOSVersion] [期望BundleID]
示例：
  python3 scripts/verify_ipa.py KoodoReader-unsigned.ipa 16.6 com.koodoreader.community
"""
import sys
import os
import zipfile
import plistlib
import tempfile
import shutil
import subprocess

def fail(msg):
    print("✗ " + msg)
    sys.exit(1)

def main():
    if len(sys.argv) < 2:
        fail("用法: python3 verify_ipa.py <ipa> [minOS] [bundleID]")
    ipa = sys.argv[1]
    want_min = sys.argv[2] if len(sys.argv) > 2 else None
    want_bid = sys.argv[3] if len(sys.argv) > 3 else None

    if not os.path.isfile(ipa):
        fail(f"文件不存在: {ipa}")

    size = os.path.getsize(ipa)
    print(f"IPA: {ipa}")
    print(f"大小: {size:,} bytes ({size/1024/1024:.1f} MB)")
    if size < 1_000_000:
        fail("IPA 过小，疑似异常")

    # 1) ZIP CRC
    with zipfile.ZipFile(ipa) as z:
        bad = z.testzip()
        if bad:
            fail(f"ZIP CRC 校验失败: {bad}")
    print("✓ ZIP CRC 完整")

    tmp = tempfile.mkdtemp(prefix="verify-ipa-")
    try:
        with zipfile.ZipFile(ipa) as z:
            z.extractall(tmp)

        apps = []
        for root, dirs, files in os.walk(tmp):
            for d in dirs:
                if d.endswith(".app"):
                    apps.append(os.path.join(root, d))
        if not apps:
            fail("未找到 Payload/*.app")
        app = apps[0]
        print(f"✓ App 目录: {app}")

        # 2) Info.plist
        plist_path = os.path.join(app, "Info.plist")
        if not os.path.isfile(plist_path):
            fail("缺少 Info.plist")
        with open(plist_path, "rb") as f:
            d = plistlib.load(f)
        minos = d.get("MinimumOSVersion")
        bid = d.get("CFBundleIdentifier")
        ver = d.get("CFBundleShortVersionString")
        build = d.get("CFBundleVersion")
        print(f"  MinimumOSVersion: {minos}")
        print(f"  Bundle ID        : {bid}")
        print(f"  Version          : {ver} ({build})")
        if want_min and minos != want_min:
            fail(f"最低系统不符: {minos} != {want_min}")
        if want_bid and bid != want_bid:
            fail(f"Bundle ID 不符: {bid} != {want_bid}")
        print("✓ Info.plist 校验通过")

        # 3) 可执行文件架构
        exe_name = d.get("CFBundleExecutable")
        if not exe_name:
            fail("Info.plist 缺少 CFBundleExecutable")
        exe = os.path.join(app, exe_name)
        if not os.path.isfile(exe):
            fail(f"找不到可执行文件: {exe}")
        try:
            out = subprocess.check_output(["file", exe], text=True)
        except Exception:
            out = ""
        print(f"  可执行文件: {out.strip()}")
        if "arm64" not in out:
            fail("可执行文件非 arm64 架构")

        # 4) 关键目录
        for sub in ["Base.lproj", "Frameworks", "Info.plist"]:
            p = os.path.join(app, sub)
            if os.path.exists(p):
                print(f"  ✓ 含 {sub}")

    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print("\n✅ IPA 验收全部通过")

if __name__ == "__main__":
    main()
