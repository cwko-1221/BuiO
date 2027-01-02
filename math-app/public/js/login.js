/**
 * Login Page Logic
 * 處理學生登入表單提交
 */

import { followToReviewSite, loginApi, requestAuth, resetLoginRecovery } from '/src/login-recovery.js';
(function() {
    'use strict';

    const form = document.getElementById('login-form');
    const studentIdInput = document.getElementById('student-id');
    const passwordInput = document.getElementById('password');
    const loginBtn = document.getElementById('login-btn');
    const errorDiv = document.getElementById('login-error');
    let editing = false;
    form.addEventListener('input', () => { editing = true; resetLoginRecovery(); });

    // 檢查是否已登入
    checkAuth();

    async function checkAuth() {
        try {
            const data = await requestAuth('/api/auth/me', 5000);
            if (!editing && data.success && data.student) {
                if (data.student.role === 'teacher') {
                    window.location.href = '/dashboard.html';
                } else {
                    window.location.href = '/quiz.html';
                }
            }
        } catch (e) {
            // 未登入，留在登入頁
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (loginBtn.disabled) return;
        editing = true;
        
        const studentId = studentIdInput.value.trim();
        const password = passwordInput.value;

        if (!studentId || !password) {
            showError(BuiI18n.t('m.loginNeedBoth'));
            return;
        }

        // 顯示載入狀態
        loginBtn.disabled = true;
        studentIdInput.readOnly = passwordInput.readOnly = true;
        loginBtn.textContent = BuiI18n.t('m.loggingIn');
        hideError();

        try {
            const data = await loginApi(studentId, password);

            if (data.success) {
                passwordInput.value = '';
                // 登入成功，跳轉
                loginBtn.textContent = BuiI18n.t('m.loginOk');
                loginBtn.style.background = 'var(--gradient-success)';
                
                setTimeout(() => {
                    if (data.student.role === 'teacher') {
                        window.location.href = '/dashboard.html';
                    } else {
                        window.location.href = '/quiz.html';
                    }
                }, 500);
            } else {
                if (followToReviewSite(data)) passwordInput.value = '';
                showError(data.message || BuiI18n.t('m.loginFailed'));
                loginBtn.disabled = false;
                studentIdInput.readOnly = passwordInput.readOnly = false;
                loginBtn.textContent = BuiI18n.t('m.startLearning');
            }
        } catch (error) {
            showError(BuiI18n.t('m.connectFailed') + (error.requestId ? ' · ' + error.requestId.slice(0, 8) : ''));
            loginBtn.disabled = false;
            studentIdInput.readOnly = passwordInput.readOnly = false;
            loginBtn.textContent = BuiI18n.t('m.loginRetry');
        }
    });

    function showError(msg) {
        errorDiv.textContent = msg;
        errorDiv.style.display = 'block';
    }

    function hideError() {
        errorDiv.style.display = 'none';
    }

    // 自動聚焦學號欄位
    studentIdInput.focus();
})();
