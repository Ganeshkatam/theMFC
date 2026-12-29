package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.BuildConfig
import `in`.grkone.mfc.rider.ui.components.MfcRiderWordmark
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
import `in`.grkone.mfc.rider.ui.components.StorefrontLineArt
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcAppBackground
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
    isOnline: Boolean,
    isBusy: Boolean,
    errorMessage: String?,
    onLogin: (email: String, password: String) -> Unit,
    onClearError: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var showPassword by rememberSaveable { mutableStateOf(false) }

    val scrollState = rememberScrollState()
    val scope = rememberCoroutineScope()
    val formBringIntoView = remember { BringIntoViewRequester() }
    val density = LocalDensity.current
    val imeBottomPx = WindowInsets.ime.getBottom(density)
    val isKeyboardOpen = imeBottomPx > 0

    val topSpacerHeight by animateDpAsState(
        targetValue = if (isKeyboardOpen) 16.dp else 56.dp,
        animationSpec = tween(220),
        label = "login_top_spacer",
    )

    LaunchedEffect(isKeyboardOpen) {
        if (isKeyboardOpen) {
            delay(120L)
            formBringIntoView.bringIntoView()
        }
    }

    MfcAppBackground(heroIntensity = 0.8f) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(scrollState),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(topSpacerHeight))

            Box(modifier = Modifier.mfcEntrance(delayMs = 40, offsetYDp = 14f)) {
                MfcRiderWordmark(compact = isKeyboardOpen)
            }

            Spacer(Modifier.height(if (isKeyboardOpen) 20.dp else 32.dp))

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .bringIntoViewRequester(formBringIntoView)
                    .padding(horizontal = 24.dp)
                    .mfcEntrance(delayMs = 120, offsetYDp = 18f),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "Rider Login",
                        fontFamily = FontFamily.Serif,
                        fontWeight = FontWeight.Bold,
                        fontSize = 27.sp,
                        color = MfcColors.Espresso,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Access your delivery account",
                        fontSize = 14.sp,
                        color = MfcColors.Muted,
                    )
                }

                Spacer(Modifier.height(4.dp))

                AnimatedVisibility(
                    visible = !isOnline,
                    enter = expandVertically() + fadeIn(),
                    exit = shrinkVertically() + fadeOut(),
                ) {
                    OfflineBanner()
                }

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "Email Address",
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MfcColors.Ink,
                        modifier = Modifier.padding(start = 4.dp),
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = {
                            email = it
                            if (errorMessage != null) onClearError()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .onFocusEvent { f ->
                                if (f.isFocused) {
                                    scope.launch {
                                        delay(180L)
                                        formBringIntoView.bringIntoView()
                                    }
                                }
                            },
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        placeholder = { Text("Enter email address", color = MfcColors.Muted) },
                        leadingIcon = {
                            Icon(Icons.Outlined.Email, contentDescription = null, tint = MfcColors.Ink)
                        },
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Next,
                        ),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MfcColors.Saffron,
                            unfocusedBorderColor = MfcColors.BorderWarm,
                            focusedContainerColor = MfcColors.Card,
                            unfocusedContainerColor = MfcColors.Card,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                    )
                }

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "Password",
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MfcColors.Ink,
                        modifier = Modifier.padding(start = 4.dp),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = {
                            password = it
                            if (errorMessage != null) onClearError()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .onFocusEvent { f ->
                                if (f.isFocused) {
                                    scope.launch {
                                        delay(180L)
                                        formBringIntoView.bringIntoView()
                                    }
                                }
                            },
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        placeholder = { Text("Enter password", color = MfcColors.Muted) },
                        leadingIcon = {
                            Icon(Icons.Outlined.Lock, contentDescription = null, tint = MfcColors.Ink)
                        },
                        trailingIcon = {
                            IconButton(
                                onClick = { showPassword = !showPassword },
                                modifier = Modifier.mfcPressScale(0.88f),
                            ) {
                                AnimatedContent(
                                    targetState = showPassword,
                                    transitionSpec = {
                                        (fadeIn(tween(150)) + scaleIn(initialScale = 0.8f)) togetherWith
                                            (fadeOut(tween(120)) + scaleOut(targetScale = 0.8f))
                                    },
                                    label = "pw_toggle_icon",
                                ) { visible ->
                                    Icon(
                                        imageVector = if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                        contentDescription = if (visible) "Hide password" else "Show password",
                                        tint = MfcColors.Muted,
                                    )
                                }
                            }
                        },
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { onLogin(email, password) }),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MfcColors.Saffron,
                            unfocusedBorderColor = MfcColors.BorderWarm,
                            focusedContainerColor = MfcColors.Card,
                            unfocusedContainerColor = MfcColors.Card,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                    )
                }

                AnimatedVisibility(
                    visible = !errorMessage.isNullOrBlank(),
                    enter = expandVertically() + fadeIn(),
                    exit = shrinkVertically() + fadeOut(),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(MfcColors.DangerBg, RoundedCornerShape(12.dp))
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                    ) {
                        Text(
                            text = errorMessage.orEmpty(),
                            color = MfcColors.Danger,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                }

                Spacer(Modifier.height(6.dp))

                Button(
                    onClick = { onLogin(email, password) },
                    enabled = !isBusy,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                        .mfcPressScale(),
                    shape = RoundedCornerShape(999.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MfcColors.Saffron,
                        contentColor = Color.White,
                    ),
                ) {
                    AnimatedContent(
                        targetState = isBusy,
                        transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                        label = "login_btn_state",
                    ) { busy ->
                        if (busy) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = Color.White,
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Text("Login", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                if (isKeyboardOpen) {
                    Spacer(Modifier.height(16.dp))
                }
            }

            if (!isKeyboardOpen) {
                Spacer(Modifier.weight(1f))
                StorefrontLineArt(
                    modifier = Modifier
                        .padding(horizontal = 8.dp, vertical = 12.dp)
                        .mfcEntrance(delayMs = 220, offsetYDp = 16f),
                )
                Text(
                    text = "Version ${BuildConfig.VERSION_NAME}",
                    fontSize = 11.sp,
                    color = MfcColors.Muted,
                    modifier = Modifier.padding(bottom = 12.dp),
                )
            }
        }
    }
}
