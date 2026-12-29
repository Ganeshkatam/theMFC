package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.TwoWheeler
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.RiderNotification
import `in`.grkone.mfc.rider.ui.components.formatOrderTime
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun NotificationsScreen(
    notifications: List<RiderNotification>,
    unreadCount: Int,
    onBack: () -> Unit,
    onMarkRead: (String) -> Unit,
    onMarkAllRead: () -> Unit,
) {
    var selectedCategory by rememberSaveable { mutableStateOf("all") }
    val filtered = if (selectedCategory == "all") {
        notifications
    } else {
        notifications.filter { it.category == selectedCategory }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .mfcPressScale(0.88f),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "Notifications",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.align(Alignment.Center),
            )
            if (unreadCount > 0) {
                IconButton(
                    onClick = onMarkAllRead,
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .mfcPressScale(0.88f),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.DoneAll,
                        contentDescription = "Mark all read",
                        tint = MfcColors.Saffron,
                    )
                }
            }
        }

        // Filter Chips: All | Orders | Updates | Branch
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf(
                "all" to "All",
                "orders" to "Orders",
                "updates" to "Updates",
                "branch" to "Branch",
            ).forEach { (id, label) ->
                val selected = selectedCategory == id
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (selected) MfcColors.Saffron else MfcColors.Card,
                    border = if (selected) null else BorderStroke(1.dp, MfcColors.BorderWarm),
                    modifier = Modifier
                        .weight(1f)
                        .height(34.dp)
                        .mfcPressScale(0.95f)
                        .clickable { selectedCategory = id },
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = label,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selected) Color.White else MfcColors.Ink,
                        )
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(32.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(
                        imageVector = Icons.Rounded.Notifications,
                        contentDescription = null,
                        tint = MfcColors.Muted,
                        modifier = Modifier.size(36.dp),
                    )
                    Text("No notifications yet", fontSize = 15.5.sp, fontWeight = FontWeight.Bold, color = MfcColors.Espresso)
                    Text("Order assignments, handovers, and branch updates will appear here.", fontSize = 12.5.sp, color = MfcColors.Muted)
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item { Spacer(Modifier.height(4.dp)) }
                items(filtered, key = { it.id }) { n ->
                    NotificationRowCard(n) {
                        if (n.isUnread) onMarkRead(n.id)
                    }
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}

@Composable
private fun NotificationRowCard(
    n: RiderNotification,
    onClick: () -> Unit,
) {
    val icon = when {
        n.title.contains("completed", ignoreCase = true) -> Icons.Rounded.Check
        n.title.contains("cash", ignoreCase = true) -> Icons.Rounded.Payments
        n.category == "orders" -> Icons.Rounded.TwoWheeler
        n.category == "branch" -> Icons.Rounded.Campaign
        else -> Icons.Rounded.Info
    }
    val iconBg = if (n.title.contains("completed", ignoreCase = true)) {
        MfcColors.OnlineGreenBg
    } else {
        MfcColors.SaffronTint
    }
    val iconTint = if (n.title.contains("completed", ignoreCase = true)) {
        MfcColors.OnlineGreen
    } else {
        MfcColors.Saffron
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        color = if (n.isUnread) MfcColors.CreamSoft else MfcColors.Card,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(
            width = 1.dp,
            color = if (n.isUnread) MfcColors.Saffron.copy(alpha = 0.35f) else MfcColors.BorderWarm,
        ),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(iconBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(19.dp))
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = n.title,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = MfcColors.Espresso,
                        modifier = Modifier.weight(1f),
                    )
                    formatOrderTime(n.createdAt)?.let { t ->
                        Text(text = t, fontSize = 11.sp, color = MfcColors.Muted)
                    }
                }
                Text(text = n.body, fontSize = 12.5.sp, color = MfcColors.Ink)
            }
            if (n.isUnread) {
                Box(
                    modifier = Modifier
                        .padding(top = 6.dp)
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(MfcColors.Saffron)
                )
            }
        }
    }
}
