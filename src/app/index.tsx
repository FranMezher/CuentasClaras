import { StyleSheet, Text, View } from 'react-native';

// Pantalla provisoria: se reemplaza por el diseño de Claude Design en la etapa 2.
export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cuentas Claras</Text>
      <Text style={styles.subtitle}>Dividí cualquier gasto con tus amigos.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 32, fontWeight: '700' },
  subtitle: { fontSize: 16, marginTop: 8, opacity: 0.7, textAlign: 'center' },
});
