-- Sign in with Apple: 탈퇴할 때 Apple 쪽 연결을 끊으려면 가입 때 받은 토큰이 필요하다
ALTER TABLE users ADD COLUMN apple_refresh_token TEXT NULL AFTER refresh_token;
