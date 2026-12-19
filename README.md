# 暴富还是破产：中国大富翁 3D

六人实时联机的可爱中国版 3D 大富翁。Vite + React + Three.js 前端，Node.js + Socket.io 权威服务器。

## 本地运行

```bash
npm install
npm run dev
```

开发时前端在 `http://localhost:5173`，游戏服务器在 `3001`。

生产环境：

```bash
npm run build
npm start
```

服务器监听 `0.0.0.0`，端口取 `process.env.PORT || 3000`，同时提供静态页面和 WebSocket。

## Render

仓库根目录的 `render.yaml` 使用：

- Build Command: `npm install && npm run build`
- Start Command: `npm start`

Render 会注入 `PORT`，服务绑定 `0.0.0.0`。

## 玩法摘要

- 创建 6 位房间码，或用邀请链接加入；房主可添加电脑补满 6 席。
- 刷新页面会用 `localStorage` 会话令牌回到原座位。
- 48 格中国大地图、区域垄断、高铁枢纽、迷你股市与 3 倍杠杆、滚动彩票、抵押与高利贷、全服大事件。
- 地图明确包含保定、杭州、大连、牡丹江。买地后可选顶奢豪宅、网红商圈、度假酒店、黑市作坊、夜市游乐场，或该城限定特色建筑（如保定驴肉火烧总店、杭州西湖茶庄、大连海鲜烧烤城、牡丹江雪乡温泉木屋）。
- 监狱只能摇骰子出狱；收费停车区落地必须缴纳 ¥1,000 才能放行。
- 路障、地雷、均贫、强买、拆迁、查税、遥控骰子、停留、嫁祸等机会卡。
- 每位玩家只能在自己的回合升级 1 处房产。
