import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { SITE, storyUrl } from '../lib/catalog';
import { colors, Screen, styles } from '../ui';

export default function MediaView() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const web = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) { web.current?.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);
  if (!id) return <Screen><Text style={styles.muted}>Story unavailable.</Text></Screen>;
  return <Screen>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.surface }}>
      <Pressable accessibilityRole="button" onPress={() => {
        if (canGoBack) web.current?.goBack();
        else if (router.canGoBack()) router.back();
        else router.replace('/');
      }}><Text style={{ color: colors.gold, fontSize: 17, paddingVertical: 4 }}>‹ Back</Text></Pressable>
      <Text numberOfLines={1} style={[styles.storyTitle, { flex: 1 }]}>{title || 'Pokayori'}</Text>
    </View>
    <WebView<object> key={attempt} ref={web} source={{ uri: storyUrl(id) }} style={{ flex: 1, backgroundColor: colors.bg }}
      domStorageEnabled javaScriptEnabled allowsFullscreenVideo allowsInlineMediaPlayback
      originWhitelist={['https://*', 'about:blank']}
      onNavigationStateChange={state => setCanGoBack(state.canGoBack)}
      onShouldStartLoadWithRequest={request => {
        if (request.url === 'about:blank' || request.isTopFrame === false) return true;
        if (request.url === SITE || request.url.startsWith(SITE + '/')) return true;
        // Android does not always provide frame identity for navigation requests.
        if (request.isTopFrame == null) return request.url.startsWith('https://');
        if (request.url.startsWith('https://')) void Linking.openURL(request.url).catch(() => {});
        return false;
      }}
      renderError={() => <View style={styles.center}>
        <Text style={styles.muted}>Couldn’t open playback.</Text>
        <Pressable onPress={() => setAttempt(value => value + 1)}><Text style={{ color: colors.gold }}>Try again</Text></Pressable>
      </View>}
    />
  </Screen>;
}
