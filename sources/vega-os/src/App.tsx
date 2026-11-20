import * as React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { WebView } from '@amazon-devices/webview';
export const App = () => {
  const [error, setError] = React.useState('');
  return (<View style={styles.container}>
    <WebView style={styles.webview} source={{uri:'https://zorvi.live/tv?device=vega'}}
      hasTVPreferredFocus={true} javaScriptEnabled={true} allowSystemKeyEvents={true}
      allowsDefaultMediaControl={true} onError={(e) => setError(String(e.nativeEvent?.description || 'Network error'))}/>
    {error ? <View style={styles.error}><Text style={styles.text}>Unable to load Zorvi: {error}</Text></View> : null}
  </View>);
};
const styles = StyleSheet.create({ container:{flex:1,backgroundColor:'#100b20'},webview:{flex:1,backgroundColor:'#100b20'},error:{padding:16,backgroundColor:'#211333'},text:{color:'#ffffff',fontSize:20}});
