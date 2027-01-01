# Flare 快手关注插件

首次通过网页 Cookie 登录后拉取关注列表并保存在插件本地存储；后续刷新时间线只读取本地关注列表，逐个抓取关注用户的最新作品，不再调用登录账号的关注列表接口。

- 登录：WebCookie（www.kuaishou.com）
- 时间线：关注（本地列表）
- 构建：`npm install && npm run package`
