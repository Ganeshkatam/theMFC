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
import androidx.compose.foundation.Image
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
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.R
import `in`.grkone.mfc.rider.ui.components.MfcRiderWordmark
import `in`.grkone.mfc.rider.ui.components.OfflineBanner
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcGentleFloat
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

    // Smoothly shrink top spacing & hide hero image when keyboard is open so fields stay front-and-center
    val topSpacerHeight by animateDpAsState(
        targetValue = if (isKeyboardOpen) 8.dp else 22.dp,
        animationSpec = tween(220),
        label = "login_top_spacer",
    )

    // Scroll login fields & button cleanly above the keyboard whenever IME opens
    LaunchedEffect(isKeyboardOpen) {
        if (isKeyboardOpen) {
            delay(120L)
            formBringIntoView.bringIntoView()
        }
    }

    MfcAppBackground(heroIntensity = 1.45f) {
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
            Spacer(Modifier.height(if (isKeyboardOpen) 10.dp else 12.dp))

            AnimatedVisibility(
                visible = !isKeyboardOpen,
                enter = expandVertically(tween(220)) + fadeIn(tween(200)),
                exit = shrinkVertically(tween(200)) + fadeOut(tween(140)),
            ) {
                Column {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 24.dp)
                            .mfcEntrance(delayMs = 120, offsetYDp = 18f)
                            .mfcGentleFloat(amplitudeDp = 4f, durationMs = 2800),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.rider_login_scooter),
                            contentDescription = "MFC delivery rider on scooter",
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(206.dp)
                                .clip(RoundedCornerShape(24.dp)),
                            contentScale = ContentScale.Crop,
                        )
                    }
                    Spacer(Modifier.height(14.dp))
                }
            }

            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(if (isKeyboardOpen) Modifier else Modifier.weight(1f, fill = true))
                    .mfcEntrance(delayMs = 200, offsetYDp = 28f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp),
                shadowElevation = 10.dp,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .bringIntoViewRequester(formBringIntoView)
                        .padding(horizontal = 24.dp, vertical = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "Rider Login",
                            fontFamily = FontFamily.Serif,
                            fontWeight = FontWeight.Bold,
                            fontSize = 24.sp,
                            color = MfcColors.Espresso,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Access your MFC delivery dashboard",
                            fontSize = 13.5.sp,
                            color = MfcColors.Muted,
                        )
                    }

                    AnimatedVisibility(
                        visible = !isOnline,
                        enter = expandVertically() + fadeIn(),
                        exit = shrinkVertically() + fadeOut(),
                    ) {
                        OfflineBanner()
                    }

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
                        shape = RoundedCornerShape(14.dp),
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
                            focusedContainerColor = MfcColors.InputBg,
                            unfocusedContainerColor = MfcColors.InputBg,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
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
                        shape = RoundedCornerShape(14.dp),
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
                            focusedContainerColor = MfcColors.InputBg,
                            unfocusedContainerColor = MfcColors.InputBg,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                    )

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

                    Spacer(Modifier.height(2.dp))

                    Button(
                        onClick = { onLogin(email, password) },
                        enabled = !isBusy,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .mfcPressScale(),
                        shape = RoundedCornerShape(14.dp),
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
                                Text("Log In", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    if (isKeyboardOpen) {
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }
}
