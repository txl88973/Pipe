import { createRoot } from 'react-dom/client';
import { App } from './app/App';

/**
 * 前端入口文件，只负责“启动”
 *
 * 职责：
 * 1) 找到 index.html 里的 #root 节点
 * 2) 挂载 React 应用根组件 <App />
 */
createRoot(document.getElementById('root')!).render(<App />);


// 为什么不包 StrictMode
/* 因为：
在 AppProviders.tsx 里有这个桥接器:
这里一旦登录，就会在 useEffect 里创建 WebSocket 连接。

如果项目包了 StrictMode，在开发环境下常见情况是：
effect 执行一次，建一个连接
cleanup 执行一次，关掉
effect 再执行一次，又建一个连接

如果封装得不严谨，可能导致：
重复连接
重复订阅
日志很乱

你以为 WebSocket 出 bug 了

所以很多带：
WebSocket
第三方 SDK
地图实例
图表实例
音视频流
复杂副作用
的项目，在开发早期会暂时不包 StrictMode，因为它会让副作用调试更“吵”。 */
