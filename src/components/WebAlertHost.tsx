import React, { useEffect, useState } from 'react';
import { Alert, AlertButton, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius } from '../theme/tokens';

type Request = { title: string; message?: string; buttons: AlertButton[] };

/**
 * react-native-web 의 Alert.alert 는 아무것도 하지 않아 신고·차단·탈퇴처럼 확인이 필요한 기능이 웹에서 멈춘다.
 * 웹에서만 Alert.alert 를 앱 안의 창으로 바꾼다. iOS·Android 는 시스템 창을 그대로 쓴다.
 */
export default function WebAlertHost() {
  const [queue, setQueue] = useState<Request[]>([]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const original = Alert.alert;
    Alert.alert = (title, message, buttons) => {
      setQueue((q) => [...q, { title, message, buttons: buttons?.length ? buttons : [{ text: '확인' }] }]);
    };
    return () => { Alert.alert = original; };
  }, []);

  const current = queue[0];
  if (!current) return null;

  const press = (button?: AlertButton) => {
    setQueue((q) => q.slice(1));
    button?.onPress?.();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => press(current.buttons.find((b) => b.style === 'cancel'))}>
      <View style={styles.overlay}>
        <View style={styles.box} accessibilityRole="alert">
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          {current.buttons.map((button, i) => (
            <TouchableOpacity key={i} style={styles.button} onPress={() => press(button)} activeOpacity={0.7} testID={`alert-button-${i}`}>
              <Text style={[
                styles.buttonText,
                button.style === 'destructive' && { color: colors.danger },
                button.style === 'cancel' && { color: colors.textSecondary, fontWeight: '500' },
              ]}>
                {button.text}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: 'rgba(0,0,0,0.4)' },
  box: { width: '100%', maxWidth: 320, paddingTop: 22, borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  title: { marginBottom: 16, paddingHorizontal: 20, fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
  message: { paddingHorizontal: 20, marginTop: -8, marginBottom: 18, fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: 'center' },
  button: { paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'center' },
  buttonText: { fontSize: 15, fontWeight: '700', color: colors.primary },
});
