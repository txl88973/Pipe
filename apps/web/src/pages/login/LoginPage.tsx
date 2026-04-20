import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, useAuthStore, type LoginRequest } from '../../features/auth';

export function LoginPage() {
  const navigate = useNavigate(); // 先拿路由能力“跳转函数”
  const user = useAuthStore((state) => state.user); // 取user
  const setSession = useAuthStore((state) => state.setSession); // 取setSession
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate('/workspace', { replace: true });
    }
  }, [navigate, user]);

  const onFinish = async (values: LoginRequest) => { // 传进来的values参数，必须符合LoginRequest这个类型
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const data = await login(values); // 调用登录接口拿到结果
      setSession(data.accessToken, data.user); // 登录成功后保存会话
      navigate('/workspace', { replace: true }); // 跳转工作台
    } catch {
      setErrorMessage('用户名或密码错误，请重试。');
    } finally {
      setSubmitting(false);  // 不管try成功还是catch失败，都要取消loading
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card title="PipeOps 登录" style={{ width: 420 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Typography.Text type="secondary">测试账号：admin / inspector，密码均为 123456。</Typography.Text>
          {errorMessage ? <Alert type="error" message={errorMessage} showIcon /> : null}
          <Form layout="vertical" onFinish={onFinish}>
            <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input placeholder="admin" autoComplete="username" />
            </Form.Item>
            <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password placeholder="123456" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              登录
            </Button>
          </Form>
        </Space>
      </Card>
    </div>
  );
}
