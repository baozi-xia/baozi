@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo   包子电竞 - 一键上传
echo ============================================
echo.

REM ---- 1. 检查是否 git 仓库 ----
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
    echo [错误] 当前目录不是 git 仓库。
    pause
    exit /b 1
)

REM ---- 2. 暂存所有改动 ----
echo [1/5] 暂存改动...
git add -A
if errorlevel 1 (
    echo [错误] 暂存失败。
    pause
    exit /b 1
)

REM ---- 3. 检查是否有改动 ----
git diff --cached --quiet
if errorlevel 1 (
    REM 有改动，生成带时间戳的提交
    for /f "tokens=1-3 delims=/ " %%a in ('date /t') do set D=%%a-%%b-%%c
    for /f "tokens=1-2 delims=: " %%a in ('time /t') do set T=%%a%%b
    echo [2/5] 提交改动...
    git commit -m "站点更新 %D% %T%"
    if errorlevel 1 (
        echo [错误] 提交失败。
        pause
        exit /b 1
    )
) else (
    echo [2/5] 没有改动，跳过提交。
)

REM ---- 4. 拉取远程（检查分叉）----
echo [3/5] 检查远程更新...
git fetch origin
if errorlevel 1 (
    echo [错误] 拉取远程失败，请检查网络后重试。
    pause
    exit /b 1
)

REM ---- 5. 检测远程是否有本地没有的提交 ----
for /f %%n in ('git rev-list --count HEAD..origin/main 2^>nul') do set REMOTE_COUNT=%%n
if "%REMOTE_COUNT%"=="" set REMOTE_COUNT=0

if %REMOTE_COUNT% GTR 0 (
    echo [4/5] 检测到远程有 %REMOTE_COUNT% 个新提交，正在合并...
    REM 保留本地版本（处理网页端上传导致的换行符差异）
    git -c core.autocrlf=false merge origin/main -X ours --no-edit -m "合并远程更新"
    if errorlevel 1 (
        echo [警告] 自动合并出现冲突，尝试中止...
        git merge --abort >nul 2>&1
        echo [错误] 请手动处理冲突后再上传。
        pause
        exit /b 1
    )
) else (
    echo [4/5] 远程无新提交，跳过合并。
)

REM ---- 6. 推送 ----
echo [5/5] 推送到 GitHub...
git push origin main
if errorlevel 1 (
    echo [错误] 推送失败，请检查网络或远程权限后重试。
    pause
    exit /b 1
)

echo.
echo ============================================
echo   上传完成！本地已与 GitHub 同步。
echo ============================================
echo.
echo 按任意键关闭窗口...
pause >nul
