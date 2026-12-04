import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { AppAlertModal } from './AppAlertModal';
import { AppButton } from './AppButton';
import { AppTextInput } from './AppTextInput';
import { Screen } from './Screen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

describe('shared UI components', () => {
  it('renders button variants, invokes presses, and disables interaction', () => {
    const onPress = jest.fn();
    const { getByRole, getByText, rerender } = render(<AppButton title="Guardar" onPress={onPress} />);
    fireEvent.press(getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(getByText('Guardar')).toBeTruthy();
    rerender(<AppButton title="Cancelar" onPress={onPress} variant="outline" />);
    expect(getByText('Cancelar')).toBeTruthy();
    rerender(<AppButton title="Borrar" onPress={onPress} variant="danger" disabled />);
    fireEvent.press(getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows labels and errors, handles focus events, and toggles password visibility', () => {
    const onFocus = jest.fn(); const onBlur = jest.fn();
    const { getByPlaceholderText, getByText, getByRole } = render(
      <AppTextInput label="Contraseña" error="Campo requerido" secureTextEntry placeholder="Clave" onFocus={onFocus} onBlur={onBlur} />,
    );
    const input = getByPlaceholderText('Clave');
    expect(getByText('Contraseña')).toBeTruthy(); expect(getByText('Campo requerido')).toBeTruthy();
    expect(input.props.secureTextEntry).toBe(true);
    fireEvent(input, 'focus'); fireEvent(input, 'blur');
    expect(onFocus).toHaveBeenCalledTimes(1); expect(onBlur).toHaveBeenCalledTimes(1);
    fireEvent.press(getByRole('button'));
    expect(getByPlaceholderText('Clave').props.secureTextEntry).toBe(false);
  });

  it('supports visible and default alerts, dispatches buttons and handles backdrop requests', () => {
    const close = jest.fn(); const edit = jest.fn();
    const { getByText, rerender } = render(<AppAlertModal visible title="Aviso" message="Detalle" onRequestClose={close} />);
    expect(getByText('Aviso')).toBeTruthy(); expect(getByText('Detalle')).toBeTruthy();
    fireEvent.press(getByText('OK')); expect(close).toHaveBeenCalledTimes(1);
    rerender(<AppAlertModal visible title="" message="" onRequestClose={close} buttons={[{ text: 'Editar', style: 'edit', onPress: edit }, { text: 'Cerrar', style: 'close' }, { text: 'Seguir', style: 'continue' }, { text: 'Borrar', style: 'destructive' }, { text: 'Cancelar', style: 'cancel' }, { text: 'Deshabilitado', style: 'disabled' }]} />);
    fireEvent.press(getByText('Editar')); expect(edit).toHaveBeenCalledTimes(1);
    expect(getByText('Cerrar')).toBeTruthy(); expect(getByText('Seguir')).toBeTruthy(); expect(getByText('Borrar')).toBeTruthy();
    expect(getByText('Cancelar')).toBeTruthy(); expect(getByText('Deshabilitado')).toBeTruthy();
  });

  it('renders scrolling, centered, non-scrolling and keyboard layouts', () => {
    const { getByText, rerender } = render(<Screen><Text>Contenido</Text></Screen>);
    expect(getByText('Contenido')).toBeTruthy();
    rerender(<Screen centered scrollable={false}><Text>Sin scroll</Text></Screen>);
    expect(getByText('Sin scroll')).toBeTruthy();
    rerender(<Screen keyboard contentStyle={{ paddingBottom: 16 }}><Text>Teclado</Text></Screen>);
    expect(getByText('Teclado')).toBeTruthy();
  });
});
