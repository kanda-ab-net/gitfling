cask "gitfling" do
  version "0.1.1"
  sha256 "1957f476c008879b2589074918f3498907e3204fadd8c3717133c6f7668f2372"

  url "https://github.com/kanda-ab-net/gitfling/releases/download/v#{version}/GitFling_#{version}_aarch64.dmg"
  name "GitFling"
  desc "git-ftp compatible GUI for deploying local Git changes over FTP/FTPS/SFTP"
  homepage "https://github.com/kanda-ab-net/gitfling"

  depends_on macos: ">= :big_sur"
  depends_on arch: :arm64

  app "GitFling.app"

  zap trash: [
    "~/Library/Application Support/gitfling",
    "~/Library/Saved Application State/com.gitfling.app.savedState",
  ]
end
